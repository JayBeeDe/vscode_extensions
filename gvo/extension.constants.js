const GVO = "gitViewOnline";

const URL_TEMPLATES = {
    "Bitbucket": "{{ baseUrl }}/projects/{% if repoDir[0] == '~' %}{{ repoDir }}{% else %}{{ repoDir | upper }}{% endif %}/repos/{{ repoName }}/browse/{{ filePath | urlencodepath }}?at={% if branchOrCommit == branch %}{{ ('refs/heads/' ~ branch) | urlencode }}{% else %}{{ hashLong }}{% endif %}{% if lines > 0 %}#{{ lineStart }}{% if lines > 1 %}-{{ lineStop }}{% endif %}{% endif %}",
    "Bitbucket Cloud": "{{ baseUrl }}/{{ repoPath }}/src/{{ branchOrCommit | urlencode }}/{{ filePath | urlencodepath }}{% if lines > 0 %}#lines-{{ lineStart }}{% if lines > 1 %}:{{ lineStop }}{% endif %}{% endif %}",
    "Forgejo": "{{ baseUrl }}/{{ repoPath }}/src/{% if branchOrCommit == branch %}branch{% else %}commit{% endif %}/{{ branchOrCommit | urlencode }}/{{ filePath | urlencodepath }}{% if lines > 0 %}#L{{ lineStart }}{% if lines > 1 %}-L{{ lineStop }}{% endif %}{% endif %}",
    "GitHub": "{{ baseUrl }}/{{ repoPath }}/blob/{{ branchOrCommit | urlencode }}/{{ filePath | urlencodepath }}{% if lines > 0 %}#L{{ lineStart }}{% if lines > 1 %}-L{{ lineStop }}{% endif %}{% endif %}",
    "GitLab": "{{ baseUrl }}/{{ repoPath }}/-/blob/{{ branchOrCommit | urlencode }}/{{ filePath | urlencodepath }}{% if lines > 0 %}#L{{ lineStart }}{% if lines > 1 %}-{{ lineStop }}{% endif %}{% endif %}",
};

const LINK_TEMPLATES = {
    "html": "<a href='{{ url | escape }}'>{{ title | escape }}</a>",
    "jira": "[{{ title }}|{{ url }}]",
    "markdown": "[{{ title }}]({{ url }})",
    "raw": "{{ url }}",
};

const MSG = {
    "COPY_URL_OPEN": "URL copied to clipboard!",
    "COPY_URL_OPEN_LINK": "Open URL",
    "NO_FILE": "No active file found!",
    "NO_PROVIDER": "has no provider URL matching. Please check gitViewOnline.providers setting!",
    "NOT_GIT_REPO": "is not part of a git repo",
    "OUTSIDE_REPO": "is outside the root of its git repo",
    "NO_REMOTE": "git repo has no remote",
    "BRANCH": "Branch",
    "NO_UPSTREAM": "has no upstream branch: the link works only once it is pushed",
    "AHEAD": "has {0} commit(s) not pushed: the link may show older content, or not work with a commit hash",
};

module.exports = { GVO, URL_TEMPLATES, LINK_TEMPLATES, MSG };
