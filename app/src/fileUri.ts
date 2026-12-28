function decodeUriPath(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw.replace(/(?:%[0-9A-Fa-f]{2})+/g, (seq) => {
      try {
        return decodeURIComponent(seq);
      } catch {
        return seq;
      }
    });
  }
}

/**
 * Converts a `file:` URI from native drag-and-drop into a local filesystem path.
 * Handles Windows drive URIs (`file:///C:/...`, `file://localhost/C:/...`, `file://C:/...`),
 * Windows UNC URIs (`file://server/share/...`), percent-encoded Unicode/spaces, and POSIX URIs.
 */
export function uriToLocalPath(uri: string): string {
  const trimmed = uri.trim();
  if (!/^file:/i.test(trimmed)) return trimmed;

  let rest = trimmed.replace(/^file:/i, "");
  let isUnc = false;

  if (rest.startsWith("//")) {
    rest = rest.slice(2);
    if (/^localhost\//i.test(rest)) {
      rest = rest.slice("localhost".length);
    } else if (/^\/{2,}[^/]/.test(rest)) {
      // Some Windows producers emit 4+ slashes for UNC paths (e.g. file:////server/share/a.png).
      rest = rest.replace(/^\/+/, "");
      isUnc = true;
    } else if (!rest.startsWith("/")) {
      if (!/^[A-Za-z](?:%3A|:)[/\\]/i.test(rest)) {
        isUnc = true;
      }
    }
  }

  const decoded = decodeUriPath(rest);

  if (isUnc) {
    return `\\\\${decoded.replace(/\//g, "\\")}`;
  }

  // Strip leading slash before Windows drive letter: "/C:/dir/a.png" -> "C:\dir\a.png"
  if (/^\/[A-Za-z]:[/\\]/.test(decoded)) {
    return decoded.slice(1).replace(/\//g, "\\");
  }
  if (/^[A-Za-z]:[/\\]/.test(decoded)) {
    return decoded.replace(/\//g, "\\");
  }

  return decoded;
}
