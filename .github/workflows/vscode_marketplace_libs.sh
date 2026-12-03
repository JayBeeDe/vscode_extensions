#!/bin/bash

function _export() {
    if [ -z "$1" ]; then
        echo "Missing argument"
        exit 1
    fi
    if [ -n "$GITHUB_ENV" ]; then
        echo "$1" >>"$GITHUB_ENV"
    fi
    # shellcheck disable=SC2163
    export "$1"
}

function checkTag() {
    GIT_TAG="$1"
    if [ -z "$GIT_TAG" ]; then
        echo "Missing GIT_TAG script argument"
        exit 2
    fi
    _export EXTENSION_SHORT="${GIT_TAG/_v*/}"
    if [ -z "$EXTENSION_SHORT" ]; then
        echo "Cannot parse extension from tag $GIT_TAG"
        exit 2
    fi
    _export GIT_ROOT_PATH="$(git rev-parse --show-toplevel)"
    if ! [ -f "${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json" ]; then
        echo "File is not defined under ${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json"
        exit 2
    fi
    _export EXTENSION_NAME="$(jq -r '.name // empty' "${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json")"
    if [ -z "$EXTENSION_NAME" ]; then
        echo "Cannot parse vscode extension name from file ${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json"
        exit 2
    fi
    _export EXTENSION_PUBLISHER="$(jq -r '.publisher // empty' "${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json")"
    if [ -z "$EXTENSION_PUBLISHER" ]; then
        echo "Cannot parse vscode extension publisher from file ${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json"
        exit 2
    fi
    _export EXTENSION_FQDN="${EXTENSION_PUBLISHER}.${EXTENSION_NAME}"
    _export EXTENSION_VERSION="${GIT_TAG/*_v/}"
    if [ -z "$EXTENSION_VERSION" ]; then
        echo "Cannot parse version from tag $GIT_TAG"
        exit 2
    fi
    if vsce show "$EXTENSION_FQDN" --json | jq -r '.versions[].version // empty' | grep -q -P "^${EXTENSION_VERSION}$"; then
        echo "Version $EXTENSION_VERSION is already published to vscode marketplace $EXTENSION_FQDN"
        exit 2
    fi
    echo "Tag $GIT_TAG sanity check is successful"
}

function setVersion() {
    PACKAGE_DATA=$(jq . "${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json")
    if [ -z "$PACKAGE_DATA" ]; then
        echo "Cannot parse json data from template file ${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json"
        exit 3
    fi
    PACKAGE_VERSION=$(jq -r '.version // empty' <<<"$PACKAGE_DATA")
    if [ -z "$PACKAGE_VERSION" ]; then
        echo "Cannot parse version to replace from template file ${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json"
        exit 3
    fi
    jq -r '.version = "'"$EXTENSION_VERSION"'"' <<<"$PACKAGE_DATA" >"${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json"
    echo "Version $EXTENSION_VERSION updated successfully to file ${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json"
    jq . "${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json" || cat "${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json"
}

function build() {
    (cd "${GIT_ROOT_PATH}/${EXTENSION_SHORT}" && npm run package)
    _export PACKAGE_PATH="${GIT_ROOT_PATH}/${EXTENSION_SHORT}/${EXTENSION_NAME}-${EXTENSION_VERSION}.vsix"
    if ! [ -f "$PACKAGE_PATH" ]; then
        echo "Missing package $PACKAGE_PATH despite build finished successfully"
        exit 4
    fi
    PACKAGE_CHECKSUM=$(sha256sum "$PACKAGE_PATH" | awk '{print $1}')
    echo "Package built successfully to $PACKAGE_PATH with sha256sum $PACKAGE_CHECKSUM"
}

function publishVscodeMarketplace() {
    if [ -z "$VSCE_PAT" ]; then
        echo "Missing PAT for vsce. Please declare a GitHub secret named VSCE_PAT"
        exit 5
    fi
    if ! [ -f "$PACKAGE_PATH" ]; then
        echo "Missing package $PACKAGE_PATH to publish"
        exit 5
    fi
    (cd "${GIT_ROOT_PATH}/${EXTENSION_SHORT}" && vsce publish --packagePath "$PACKAGE_PATH" --pat "$VSCE_PAT")
}

function checkVscodeMarketplacePublication() {
    TTL=10
    INTERVAL=90
    while [ $TTL -gt 0 ]; do
        if vsce show "$EXTENSION_FQDN" --json | jq -r '.versions[].version // empty' | grep -q -P "^${EXTENSION_VERSION}$"; then
            echo "Package version $EXTENSION_VERSION published successfully to $EXTENSION_FQDN"
            exit 0
        fi
        echo "Waiting ${INTERVAL}s for API to check package $EXTENSION_FQDN version $EXTENSION_VERSION publication ($TTL attempt(s) left)..."
        sleep $INTERVAL
        TTL=$((TTL - 1))
    done
    echo "An error has occured while publishing package ${EXTENSION_FQDN}: version $EXTENSION_VERSION not found after $TTL attempts with an interval of ${INTERVAL}s"
    exit 6
}

function publishOpenVSX() {
    if [ -z "$OVSX_PAT" ]; then
        echo "Missing PAT for ovsx. Please declare a GitHub secret named OVSX_PAT"
        exit 7
    fi
    if ! [ -f "$PACKAGE_PATH" ]; then
        echo "Missing package $PACKAGE_PATH to publish"
        exit 7
    fi
    (cd "${GIT_ROOT_PATH}/${EXTENSION_SHORT}" && ovsx publish --packagePath "$PACKAGE_PATH" --pat "$OVSX_PAT")
}

function checkOpenVSXPublication() {
    TTL=10
    INTERVAL=30
    while [ $TTL -gt 0 ]; do
        if curl -sf "https://open-vsx.org/api/${EXTENSION_PUBLISHER}/${EXTENSION_NAME}/${EXTENSION_VERSION}" >/dev/null; then
            echo "Package version $EXTENSION_VERSION published successfully to Open VSX $EXTENSION_FQDN"
            exit 0
        fi
        echo "Waiting ${INTERVAL}s for Open VSX API to check package $EXTENSION_FQDN version $EXTENSION_VERSION publication ($TTL attempt(s) left)..."
        sleep $INTERVAL
        TTL=$((TTL - 1))
    done
    echo "An error has occured while publishing package ${EXTENSION_FQDN} to Open VSX: version $EXTENSION_VERSION not found"
    exit 8
}

# Prints the git refs whose changes make the change log, newest first: the tag of
# the version being released (or HEAD when that tag does not exist yet, as on the ci
# branch), then every earlier tag of the extension.
function _changelogRefs() {
    local current_tag tag started=0
    current_tag="${EXTENSION_SHORT}_v${EXTENSION_VERSION}"
    if [ -z "$(git -C "$GIT_ROOT_PATH" tag -l "$current_tag")" ]; then
        echo "HEAD"
        started=1
    fi
    while read -r tag; do
        if [ "$tag" == "$current_tag" ]; then
            started=1
        fi
        if [ "$started" -eq 1 ]; then
            echo "$tag"
        fi
    done < <(git -C "$GIT_ROOT_PATH" tag -l "${EXTENSION_SHORT}_v*" --sort=-v:refname)
}

# Prints the changes between two refs ($2 empty: since the beginning) as Markdown
# lists, from the commits whose component lists the extension, e.g. "feat(fo): ..."
# or "fix(ci,fo): ...". Other types (test, specs...) are left out: not user-facing.
function _changelogBody() {
    local ref="$1" previous="$2" range repo_url
    range="$ref"
    if [ -n "$previous" ]; then
        range="${previous}..${ref}"
    fi
    repo_url="$(jq -r '.repository.url // empty' "${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json")"
    repo_url="${repo_url%.git}"
    git -C "$GIT_ROOT_PATH" log --no-merges --format='%H%x09%s' "$range" | awk -F '\t' -v component="$EXTENSION_SHORT" -v url="$repo_url" '
        {
            if (match($2, /^[a-z]*\([^)]*\): */) == 0) next
            head = substr($2, 1, RLENGTH)
            subject = substr($2, RLENGTH + 1)
            type = head
            sub(/\(.*/, "", type)
            components = head
            sub(/^[^(]*\(/, "", components)
            sub(/\).*/, "", components)
            n = split(components, list, ",")
            found = 0
            for (i = 1; i <= n; i++) if (list[i] == component) found = 1
            if (!found || subject == "") next
            line = "- " toupper(substr(subject, 1, 1)) substr(subject, 2)
            if (url != "") line = line " ([" substr($1, 1, 7) "](" url "/commit/" $1 "))"
            if (type == "feat") feat = feat line "\n"
            else if (type == "fix" || type == "") fix = fix line "\n"
            else if (type == "docs") docs = docs line "\n"
        }
        END {
            if (feat != "") printf "### Features\n\n%s\n", feat
            if (fix != "") printf "### Fixes\n\n%s\n", fix
            if (docs != "") printf "### Documentation\n\n%s\n", docs
        }'
}

# Writes the extension's CHANGELOG.md, packaged in the vsix: the VS Code Marketplace
# shows it in its Changelog tab, Open VSX in its Changes tab.
function changelog() {
    local refs i ref previous version date body
    mapfile -t refs < <(_changelogRefs)
    {
        echo "# Change Log"
        echo
        echo "All notable changes to $(jq -r '.displayName // .name' "${GIT_ROOT_PATH}/${EXTENSION_SHORT}/package.json"), generated from the git history."
        for i in "${!refs[@]}"; do
            ref="${refs[$i]}"
            previous="${refs[$((i + 1))]:-}"
            if [ "$ref" == "HEAD" ]; then
                version="$EXTENSION_VERSION"
                date="$(date +%Y-%m-%d)"
            else
                version="${ref#"${EXTENSION_SHORT}"_v}"
                date="$(git -C "$GIT_ROOT_PATH" log -1 --format=%cs "$ref")"
            fi
            body="$(_changelogBody "$ref" "$previous")"
            echo
            echo "## ${version} (${date})"
            echo
            echo "${body:-No user-facing changes.}"
        done
    } >"${GIT_ROOT_PATH}/${EXTENSION_SHORT}/CHANGELOG.md"
    echo "Change log written to ${GIT_ROOT_PATH}/${EXTENSION_SHORT}/CHANGELOG.md"
    cat "${GIT_ROOT_PATH}/${EXTENSION_SHORT}/CHANGELOG.md"
}

# Exports RELEASE_NOTES, the changes of the version being released, for the GitHub release.
function releaseNotes() {
    local refs notes delimiter
    mapfile -t refs < <(_changelogRefs)
    notes="$(_changelogBody "${refs[0]}" "${refs[1]:-}")"
    notes="${notes:-No user-facing changes.}"
    if [ -n "$GITHUB_ENV" ]; then
        delimiter="RELEASE_NOTES_$(date +%s%N)"
        {
            echo "RELEASE_NOTES<<${delimiter}"
            echo "$notes"
            echo "$delimiter"
        } >>"$GITHUB_ENV"
    fi
    export RELEASE_NOTES="$notes"
    echo "$RELEASE_NOTES"
}
