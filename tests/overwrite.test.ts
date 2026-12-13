import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const prompts = [
  "Project name", "Which apps", "Database?", "API framework?", "Additional packages?",
  "Add testing setup?", "Add GitHub Actions CI?", "Add deployment config?", "Overwrite?",
];

for (const [action, key] of Object.entries({ no: "n", escape: "\x1b", interrupt: "\x03", yes: "y" })) {
  test(`overwrite prompt: ${action}`, async () => {
    const cwd = await mkdtemp(join(tmpdir(), "edhor-stack-"));
    const target = join(cwd, "example");
    const original = join(target, "original.txt");
    await mkdir(target);
    await writeFile(original, "keep me");

    let step = 0;
    let output = "";
    const child = Bun.spawn(["node", join(import.meta.dir, "../dist/index.js"), "example"], {
      cwd,
      terminal: {
        cols: 120,
        rows: 40,
        data(terminal, bytes) {
          output += Buffer.from(bytes).toString();
          if (step < prompts.length && output.includes(prompts[step])) {
            output = "";
            step++;
            terminal.write(step === prompts.length ? key : "\r");
          }
        },
      },
    });
    const timer = setTimeout(() => {
      child.kill();
    }, 3500);
    try {
      expect(await child.exited).toBe(0);
      expect(step).toBe(prompts.length);
      expect(await Bun.file(join(target, "package.json")).exists()).toBe(action === "yes");
      if (action === "yes") expect(await Bun.file(original).exists()).toBe(false);
      else expect(await Bun.file(original).text()).toBe("keep me");
    } finally {
      clearTimeout(timer);
      child.terminal?.close();
      await rm(cwd, { recursive: true, force: true });
    }
  });
}
