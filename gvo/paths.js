// POSIX path helpers on URI paths: the extension also runs in VS Code for the web, without Node's path module

function dirname(path) {
    const index = path.lastIndexOf("/");
    if (index < 0) {
        return ".";
    }
    return index === 0 ? "/" : path.slice(0, index);
}

function basename(path) {
    return path.slice(path.lastIndexOf("/") + 1);
}

// Windows drive letters may differ in case between two URIs of the same file
function normalize(path) {
    return path.replace(/^\/([A-Za-z]):/, (match, drive) => `/${drive.toLowerCase()}:`).replace(/\/+$/, "");
}

// Path of uri relative to rootUri ("" for the root itself), or null when uri is not inside rootUri
function relativePath(rootUri, uri) {
    if (rootUri.scheme !== uri.scheme || rootUri.authority !== uri.authority) {
        return null;
    }
    const root = normalize(rootUri.path);
    const target = normalize(uri.path);
    if (target === root) {
        return "";
    }
    if (!target.startsWith(`${root}/`)) {
        return null;
    }
    return target.slice(root.length + 1);
}

module.exports = { basename, dirname, relativePath };
