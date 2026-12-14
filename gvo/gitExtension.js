const vscode = require("vscode");

// Git information from VS Code's built-in Git extension: desktop and remote windows (SSH, WSL, containers, Codespaces).
// That extension has no browser version: in VS Code for the web, it is absent and this source gives nothing.

const INIT_TIMEOUT_MS = 5000;

async function getGitApi() {
    const extension = vscode.extensions.getExtension("vscode.git");
    if (!extension) {
        return null;
    }
    const gitExtension = extension.isActive ? extension.exports : await extension.activate();
    if (!gitExtension || !gitExtension.enabled) {
        return null; // git.enabled set to false, or no git binary found by the Git extension
    }
    const api = gitExtension.getAPI(1);
    if (api.state !== "initialized") {
        // repositories are still being discovered, right after startup
        await new Promise((resolve) => {
            const timer = setTimeout(done, INIT_TIMEOUT_MS);
            const listener = api.onDidChangeState((state) => state === "initialized" && done());
            function done() {
                clearTimeout(timer);
                listener.dispose();
                resolve();
            }
        });
    }
    return api;
}

async function fromGitExtension(uri) {
    let api;
    try {
        api = await getGitApi();
    } catch (error) {
        console.warn("Built-in Git extension not usable:", error);
        return null;
    }
    const repository = api && api.getRepository(uri);
    const head = repository && repository.state.HEAD;
    if (!head || !head.commit) {
        return null; // not in a repository the Git extension knows, or its state is not read yet
    }
    return {
        source: "the built-in Git extension",
        rootUri: repository.rootUri,
        remotes: repository.state.remotes
            .map((remote) => ({ name: remote.name, url: remote.fetchUrl || remote.pushUrl }))
            .filter((remote) => remote.url),
        branch: head.name || null, // null when HEAD is detached
        commit: head.commit,
        upstream: head.upstream ? { remote: head.upstream.remote, branch: head.upstream.name } : null,
        ahead: head.upstream ? head.ahead : undefined,
    };
}

module.exports = { fromGitExtension };
