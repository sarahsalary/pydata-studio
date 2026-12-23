'use strict';

// A private JSON-lines channel with FIFO replies. A framing failure is fatal:
// continuing could associate a later reply with the wrong edit or execution.
const MAX_FRAME = 64 * 1024 * 1024;

function bindWorker(child, onFailure, maxFrame = MAX_FRAME) {
    const pending = [];
    let closed = false;
    let buffer = '';
    let bufferedBytes = 0;

    function fail(reason) {
        if (closed) return false;
        closed = true;
        buffer = '';
        bufferedBytes = 0;
        while (pending.length) pending.shift().reject(reason);
        return true;
    }

    function abort(reason) {
        const error = reason instanceof Error ? reason : new Error(String(reason));
        if (fail(error)) onFailure(error);
    }

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
        if (closed) return;
        // Measure UTF-8 bytes, not JavaScript UTF-16 code units.
        bufferedBytes += Buffer.byteLength(chunk, 'utf8');
        buffer += chunk;
        let end;
        while ((end = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, end);
            const bytes = Buffer.byteLength(line, 'utf8');
            if (bytes > maxFrame) return abort(new Error('Python response exceeded the protocol limit.'));
            bufferedBytes -= bytes + 1;
            buffer = buffer.slice(end + 1);
            let message;
            try {
                message = JSON.parse(line);
            } catch {
                return abort(new Error('Invalid JSON response from Python. Restart the session.'));
            }
            if (!message || typeof message.output !== 'string' || !pending.length) {
                return abort(new Error('Unexpected Python protocol reply. Restart the session.'));
            }
            pending.shift().resolve(message);
        }
        if (bufferedBytes > maxFrame) abort(new Error('Python response exceeded the protocol limit.'));
    });
    child.stdout.on('error', abort);
    child.stdin.on('error', abort);
    child.on('error', e => abort(new Error(e.message + ' — PyData Studio: Set Python Executable')));
    // "close" occurs after stdout has been drained, unlike the earlier exit event.
    child.on('close', (code, signal) => abort(new Error('Python exited (' + (signal || code) + ')')));

    function send(request) {
        if (closed) return Promise.reject(new Error('Python session is closed.'));
        if (!request || typeof request !== 'object' || Array.isArray(request))
            return Promise.reject(new Error('Invalid Python request.'));
        let text;
        try {
            text = JSON.stringify(request) + '\n';
        } catch (e) {
            return Promise.reject(e);
        }
        if (Buffer.byteLength(text, 'utf8') > maxFrame) return Promise.reject(new Error('Python request exceeded the protocol limit.'));
        return new Promise((resolve, reject) => {
            pending.push({ resolve, reject });
            // Catch both synchronous stream failures and asynchronous write errors.
            try {
                child.stdin.write(text, error => { if (error) abort(error); });
            } catch (error) {
                abort(error);
            }
        });
    }

    return { child, fail, send };
}

module.exports = { bindWorker };
