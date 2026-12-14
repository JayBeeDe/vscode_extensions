// Files opened from GitHub without a clone (github.dev, vscode.dev/github/...): the Remote Repositories extension shows
// them under vscode-vfs://github/<owner>/<repo>/<path>, with no git repository to read. A ref other than the default
// branch is carried in the authority, after "github+", as hex-encoded JSON ({"v":1,"ref":{"type":...,"id":"..."}}):
// an undocumented format, read on a best-effort basis.

const decoder = new TextDecoder();

function decodeHexJson(hex) {
    if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) {
        return null;
    }
    const bytes = new Uint8Array(hex.match(/../g).map((byte) => parseInt(byte, 16)));
    try {
        return JSON.parse(decoder.decode(bytes));
    } catch {
        return null;
    }
}

// { owner, repo, ref } from the parts of a vscode-vfs://github URI, or null for any other URI
function parseGithubVfsUri(scheme, authority, path) {
    if (scheme !== "vscode-vfs") {
        return null;
    }
    const plus = authority.indexOf("+");
    if ((plus < 0 ? authority : authority.slice(0, plus)) !== "github") {
        return null;
    }
    const [owner, repo] = path.split("/").filter(Boolean);
    if (!owner || !repo) {
        return null;
    }
    const metadata = plus < 0 ? null : decodeHexJson(authority.slice(plus + 1));
    const id = metadata && metadata.ref && typeof metadata.ref.id === "string" ? metadata.ref.id : null;
    let ref = null;
    if (id && /^[0-9a-f]{40}$/i.test(id)) {
        ref = { commit: id };
    } else if (id && !/^\d+$/.test(id)) {
        ref = { branch: id }; // a branch or a tag; a number is a pull request, left to the default branch
    }
    return { owner, repo, ref };
}

function fromGithubVfs(uri) {
    const parsed = parseGithubVfsUri(uri.scheme, uri.authority, uri.path);
    if (!parsed) {
        return null;
    }
    const { owner, repo, ref } = parsed;
    // no ref known: "HEAD", which GitHub resolves to the default branch
    const branch = ref ? ref.branch || null : "HEAD";
    return {
        source: "the GitHub repository URI",
        rootUri: uri.with({ path: `/${owner}/${repo}` }),
        remotes: [{ name: "origin", url: `https://github.com/${owner}/${repo}.git` }],
        branch,
        commit: ref ? ref.commit || null : null,
        upstream: branch ? { remote: "origin", branch } : null, // what is browsed is on GitHub already
        ahead: 0,
    };
}

module.exports = { fromGithubVfs, parseGithubVfsUri };
