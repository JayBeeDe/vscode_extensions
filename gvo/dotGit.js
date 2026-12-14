const vscode = require("vscode");
const { dirname } = require("./paths");

// Git information read straight from the .git folder through vscode.workspace.fs: works on any file system VS Code
// can read, such as a local folder opened in vscode.dev, and on desktop when the built-in Git extension is off.

const decoder = new TextDecoder();
const MAX_REF_DEPTH = 5;

async function readText(uri) {
    try {
        return decoder.decode(await vscode.workspace.fs.readFile(uri));
    } catch {
        return null;
    }
}

async function fileType(uri) {
    try {
        return (await vscode.workspace.fs.stat(uri)).type;
    } catch {
        return 0;
    }
}

// A path written in a git file (gitdir:, commondir): absolute, or relative to the folder holding that file
function resolveGitPath(dirUri, written) {
    const path = written.trim().replace(/\\/g, "/");
    if (path.startsWith("/")) {
        return dirUri.with({ path });
    }
    if (/^[A-Za-z]:\//.test(path)) {
        return dirUri.with({ path: `/${path}` });
    }
    return vscode.Uri.joinPath(dirUri, path);
}

// The folder holding .git, walking up from uri; .git is a file ("gitdir: ...") in worktrees and submodules
async function findRepository(uri) {
    let dir = (await fileType(uri)) & vscode.FileType.Directory ? uri : uri.with({ path: dirname(uri.path) });
    for (;;) {
        const dotGit = vscode.Uri.joinPath(dir, ".git");
        const type = await fileType(dotGit);
        if (type & vscode.FileType.Directory) {
            return { rootUri: dir, gitDir: dotGit };
        }
        if (type & vscode.FileType.File) {
            const match = /^gitdir:\s*(.+)$/m.exec((await readText(dotGit)) || "");
            if (match) {
                return { rootUri: dir, gitDir: resolveGitPath(dir, match[1]) };
            }
        }
        const parent = dirname(dir.path);
        if (parent === dir.path) {
            return null;
        }
        dir = dir.with({ path: parent });
    }
}

// The commit a ref points to: loose ref file, else packed-refs
async function resolveRef(gitDir, commonDir, ref, depth = 0) {
    for (const dir of [gitDir, commonDir]) {
        const content = ((await readText(vscode.Uri.joinPath(dir, ref))) || "").trim();
        const symbolic = /^ref:\s*(\S+)$/.exec(content);
        if (symbolic) {
            return depth < MAX_REF_DEPTH ? resolveRef(gitDir, commonDir, symbolic[1], depth + 1) : null;
        }
        if (content) {
            return content;
        }
    }
    const packedRefs = (await readText(vscode.Uri.joinPath(commonDir, "packed-refs"))) || "";
    for (const line of packedRefs.split(/\r?\n/)) {
        const match = /^([0-9a-f]{40,64}) (\S+)$/.exec(line);
        if (match && match[2] === ref) {
            return match[1];
        }
    }
    return null;
}

// The [remote "<name>"] url and [branch "<name>"] remote/merge entries of a git config file
function parseConfig(text) {
    const remotes = [];
    const branches = {};
    let section = null;
    for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#") || line.startsWith(";")) {
            continue;
        }
        const header = /^\[\s*([A-Za-z0-9.-]+)(?:\s+"((?:[^"\\]|\\.)*)")?\s*\]/.exec(line);
        if (header) {
            section = {
                name: header[1].toLowerCase(),
                subsection: header[2] === undefined ? null : header[2].replace(/\\(.)/g, "$1"),
            };
            continue;
        }
        const entry = /^([A-Za-z][A-Za-z0-9-]*)\s*(?:=\s*(.*))?$/.exec(line);
        if (!section || section.subsection === null || !entry) {
            continue;
        }
        const key = entry[1].toLowerCase();
        const rawValue = (entry[2] || "").trim();
        const quoted = /^"((?:[^"\\]|\\.)*)"/.exec(rawValue);
        const value = quoted ? quoted[1].replace(/\\(.)/g, "$1") : rawValue.replace(/\s+[#;].*$/, "");
        if (section.name === "remote" && key === "url" && !remotes.some((remote) => remote.name === section.subsection)) {
            remotes.push({ name: section.subsection, url: value });
        } else if (section.name === "branch" && (key === "remote" || key === "merge")) {
            branches[section.subsection] = { ...branches[section.subsection], [key]: value };
        }
    }
    return { remotes, branches };
}

async function fromDotGit(uri) {
    const repository = await findRepository(uri);
    if (!repository) {
        return null;
    }
    const { rootUri, gitDir } = repository;
    // a worktree's own folder holds HEAD; the refs and the config are in the main repository's .git (commondir)
    const commonDirPath = await readText(vscode.Uri.joinPath(gitDir, "commondir"));
    const commonDir = commonDirPath ? resolveGitPath(gitDir, commonDirPath) : gitDir;

    const head = ((await readText(vscode.Uri.joinPath(gitDir, "HEAD"))) || "").trim();
    const headRef = /^ref:\s*(\S+)$/.exec(head);
    const branch = headRef && headRef[1].startsWith("refs/heads/") ? headRef[1].slice("refs/heads/".length) : null;
    const commit = headRef ? await resolveRef(gitDir, commonDir, headRef[1]) : head || null;
    if (!commit) {
        return null; // no commit yet
    }

    const { remotes, branches } = parseConfig((await readText(vscode.Uri.joinPath(commonDir, "config"))) || "");
    const tracking = branch && branches[branch];
    let upstream = null;
    let ahead;
    if (tracking && tracking.remote && tracking.remote !== "." && tracking.merge && tracking.merge.startsWith("refs/heads/")) {
        upstream = { remote: tracking.remote, branch: tracking.merge.slice("refs/heads/".length) };
        // without walking the history, only "same commit as the remote branch" is certain
        const remoteCommit = await resolveRef(gitDir, commonDir, `refs/remotes/${upstream.remote}/${upstream.branch}`);
        ahead = remoteCommit === commit ? 0 : undefined;
    }
    return { source: "the .git folder", rootUri, remotes, branch, commit, upstream, ahead };
}

module.exports = { fromDotGit, parseConfig };
