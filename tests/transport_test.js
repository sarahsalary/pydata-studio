'use strict';
const assert = require('assert');
const { EventEmitter } = require('events');
const { PassThrough } = require('stream');
const { bindWorker } = require('../transport');

// Model the process streams so each failure can be reproduced without race-prone sleeps.
function fixture(maxFrame) {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    const failures = [];
    const worker = bindWorker(child, error => failures.push(error.message), maxFrame);
    return { child, worker, failures };
}

(async () => {
    {
        const { child, worker, failures } = fixture();
        const one = worker.send({ op: 'list' }), two = worker.send({ op: 'list' });
        child.stdout.write('{"out');
        child.stdout.write('put":"one"}\n{"output":"two"}\n');
        assert.strictEqual((await one).output, 'one');
        assert.strictEqual((await two).output, 'two');
        const circular = {}; circular.self = circular;
        await assert.rejects(worker.send(circular), /circular/i);
        const next = worker.send({ op: 'list' });
        child.stdout.write('{"output":"three"}\n');
        assert.strictEqual((await next).output, 'three');
        assert.deepStrictEqual(failures, []);
    }
    {
        const { child, worker, failures } = fixture();
        const result = assert.rejects(worker.send({ op: 'list' }), /Invalid JSON/);
        child.stdout.write('not a protocol reply\n');
        await result;
        await assert.rejects(worker.send({ op: 'list' }), /closed/);
        child.emit('close', 1);
        assert.strictEqual(failures.length, 1);
    }
    {
        const { child, worker, failures } = fixture(64);
        await assert.rejects(worker.send({ code: 'x'.repeat(100) }), /request exceeded/);
        const result = assert.rejects(worker.send({ op: 'list' }), /response exceeded/);
        child.stdout.write('x'.repeat(65));
        await result;
        assert.strictEqual(failures.length, 1);
    }
    {
        const { child, worker, failures } = fixture();
        const result = assert.rejects(worker.send({ op: 'list' }), /exited/);
        child.emit('close', 9);
        await result;
        assert.strictEqual(failures.length, 1);
    }
    {
        const { child, worker, failures } = fixture();
        const result = assert.rejects(worker.send({ op: 'list' }), /write failure/);
        child.stdin.emit('error', Error('write failure'));
        await result;
        assert.strictEqual(failures.length, 1);
    }
    {
        // UTF-8 bytes can exceed the frame budget even when JS length does not.
        const { child, worker, failures } = fixture(64);
        await assert.rejects(worker.send({ code: '\u00e9'.repeat(40) }), /request exceeded/);
        await assert.rejects(worker.send(null), /Invalid Python request/);
        const result = assert.rejects(worker.send({ op: 'list' }), /response exceeded/);
        child.stdout.write(JSON.stringify({ output: '\u00e9'.repeat(35) }) + '\n');
        await result;
        assert.strictEqual(failures.length, 1);
    }
    console.log('Protocol framing, write failure and worker lifecycle tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
