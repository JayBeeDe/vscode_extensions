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

module.exports = { GVO, URL_TEMPLATES, LINK_TEMPLATES };
