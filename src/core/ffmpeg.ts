import { spawn } from 'child_process';

export interface RunResult {
  stdout: Buffer;
  stderr: string;
  code: number;
}

/** Run a binary and collect its output. Never shells out, so arguments need no quoting. */
export function run(bin: string, args: string[], maxBuffer = 256 * 1024 * 1024): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const out: Buffer[] = [];
    let outLen = 0;
    let err = '';

    child.stdout.on('data', (d: Buffer) => {
      outLen += d.length;
      if (outLen > maxBuffer) {
        child.kill('SIGKILL');
        reject(new Error(`${bin} produced more than ${maxBuffer} bytes of output`));
        return;
      }
      out.push(d);
    });
    child.stderr.on('data', (d: Buffer) => {
      // Keep only the tail; ffmpeg can be extremely chatty.
      err = (err + d.toString()).slice(-8000);
    });
    child.on('error', (e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') {
        reject(
          new Error(
            `Could not find "${bin}". ffmpeg and ffprobe must be installed and on PATH. ` +
              'They are not preinstalled on GitHub-hosted runners: install ffmpeg in a ' +
              'step before this one, or set the ffmpeg-path and ffprobe-path inputs.'
          )
        );
      } else {
        reject(e);
      }
    });
    child.on('close', (code) => {
      resolve({ stdout: Buffer.concat(out), stderr: err, code: code ?? -1 });
    });
  });
}

/** Run and throw a useful error if the exit code is non-zero. */
export async function runOrThrow(bin: string, args: string[], what: string): Promise<RunResult> {
  const res = await run(bin, args);
  if (res.code !== 0) {
    const tail = res.stderr.trim().split('\n').slice(-6).join('\n');
    throw new Error(`${what} failed (exit ${res.code}).\n${tail}`);
  }
  return res;
}
