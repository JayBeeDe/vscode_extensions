const { fromDotGit } = require("./dotGit");
const { fromGitExtension } = require("./gitExtension");
const { fromGithubVfs } = require("./githubVfs");

// Repository information for a file or folder URI, from the first source that knows it:
// {
//   source: name of the source, for the logs
//   rootUri: the repository's root folder
//   remotes: [{ name, url }]
//   branch: local branch name, null when HEAD is detached
//   commit: commit of HEAD, null when unknown (GitHub URI without a commit)
//   upstream: { remote, branch } the local branch tracks, null when none
//   ahead: commits of the branch not pushed to its upstream, undefined when unknown
// }
// or null when the URI is not in a git repository.
async function getRepoInfo(uri) {
    return fromGithubVfs(uri) || (await fromGitExtension(uri)) || (await fromDotGit(uri));
}

module.exports = { getRepoInfo };
