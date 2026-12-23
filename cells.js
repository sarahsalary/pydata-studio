'use strict';
// Recognize standalone marker comments, not markers in multiline strings.
// Return source ranges for both the leading code and each standalone cell marker.
function cells(source) {
    const lines = source.split(/\r?\n/), markers = [];
    let triple = null;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!triple && /^\s*#\s*%%(?:\s|$|\[)/.test(line)) {
            markers.push(i);
            continue;
        }
        for (let j = 0; j < line.length; j++) {
            if (line[j] === '\\') {
                j++;
                continue;
            }
            if (triple) {
                if (line.slice(j, j + 3) === triple) {
                    triple = null;
                    j += 2;
                }
                continue;
            }
            if (line[j] === '#')
                break;
            if (line[j] === '"' || line[j] === "'") {
                const q = line[j];
                if (line.slice(j, j + 3) === q.repeat(3)) {
                    triple = q.repeat(3);
                    j += 2;
                    continue;
                }
                while (++j < line.length) {
                    if (line[j] === '\\') {
                        j++;
                        continue;
                    }
                    if (line[j] === q)
                        break;
                }
            }
        }
    }
    const result = [];
    if (!markers.length || markers[0] > 0)
        result.push({ marker: 0, start: 0, end: markers[0] ?? lines.length, code: lines.slice(0, markers[0] ?? lines.length).join('\n') });
    markers.forEach((m, i) => { const end = markers[i + 1] ?? lines.length; result.push({ marker: m, start: m + 1, end, code: lines.slice(m + 1, end).join('\n') }); });
    return result;
}
module.exports = { cells };
