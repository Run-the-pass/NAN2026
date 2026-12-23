// 그림 원본(art/*.lua)을 Aseprite로 그려 public에 내보낸다.
//   node art/build.mjs          전부 다시 그린다
//   node art/build.mjs --check  내보낸 그림이 규칙(팔레트·반투명·지글거림)을 지키는지만 본다
// 손으로 고치고 싶으면 art/*.aseprite를 Aseprite로 열어 고친 뒤 --export만 돌린다.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const art = dirname(fileURLToPath(import.meta.url));
const out = join(art, "../public");
const app = process.env.ASEPRITE ?? join(
  homedir(),
  "Library/Application Support/Steam/steamapps/common/Aseprite/Aseprite.app/Contents/MacOS/aseprite",
);
const run = (...args) => {
  try {
    return execFileSync(app, ["-b", ...args], { cwd: art, encoding: "utf8" });
  } catch (error) {
    // Aseprite는 스크립트 오류를 표준 출력으로 알려 준다.
    console.error(error.stdout || error.message);
    process.exit(1);
  }
};
const files = (test) => readdirSync(art).filter((name) => name.endsWith(".aseprite") && test(name)).sort();
const title = (name) => name.replace(".aseprite", "");

if (!process.argv.includes("--check")) {
  if (!process.argv.includes("--export")) {
    for (const name of files(() => true)) rmSync(join(art, name));
    for (const script of ["slimes", "food", "kitchen", "fx", "ui", "street", "cover"]) {
      run("--script-param", `dir=${art}`, "--script", join(art, `${script}.lua`));
    }
  }
  for (const folder of ["art", "food", "stations", "slimes", "ui", "text", "home", "tiles"]) {
    rmSync(join(out, folder), { recursive: true, force: true });
    if (folder !== "tiles") mkdirSync(join(out, folder), { recursive: true });
  }
  // 게임 화면은 아틀라스 한 장만 받는다. 이름은 "파일:태그:번호"다.
  run(
    ...files((name) => /^(slime|food|station|fx|tiles|lantern|knife)/.test(name)),
    ...["ui-water", "ui-energy", "ui-flame", "ui-leaf", "ui-arrow", "ui-check"].map((name) => `${name}.aseprite`),
    "--sheet", join(out, "art/kitchen.png"), "--sheet-pack", "--shape-padding", "1",
    "--data", join(out, "art/kitchen.json"), "--format", "json-array",
    "--filename-format", "{title}:{tag}:{tagframe}",
  );
  const data = JSON.parse(readFileSync(join(out, "art/kitchen.json"), "utf8"));
  writeFileSync(join(out, "art/kitchen.json"), JSON.stringify({
    frames: data.frames,
    meta: { image: "kitchen.png", format: "RGBA8888", size: data.meta.size, scale: "1" },
  }));
  // DOM에서 쓰는 낱장. 첫 프레임만 있으면 된다.
  const still = (name, to, ...extra) => run("--frame-range", "0,0", name, ...extra, "--save-as", join(out, to));
  for (const name of files((one) => one.startsWith("food-"))) still(name, `food/${title(name).slice(5)}.png`);
  for (const name of files((one) => one.startsWith("station-"))) still(name, `stations/${title(name).slice(8)}.png`);
  still("knife.aseprite", "stations/knife.png", "--trim");
  // 비어 있으면 무엇인지 모를 설비는 채워진 모습을 아이콘으로 쓴다.
  for (const [name, tag] of [["stove", "icon"], ["dish-rack", "5"], ["dish-return", "3"], ["trash", "2"]]) {
    run("--tag", tag, `station-${name}.aseprite`, "--save-as", join(out, `stations/${name}.png`));
  }
  for (const name of files((one) => one.startsWith("ui-"))) {
    const to = title(name).slice(3);
    still(name, `ui/${to}.png`, "--scale", to.startsWith("cursor") ? "2" : "1");
  }
  // 제목 글자는 픽셀 그림이 아니다. titles.py가 원본에서 뽑아 둔 것을 그대로 옮긴다.
  for (const name of readdirSync(join(art, "titles"))) copyFileSync(join(art, "titles", name), join(out, "text", name));
  still("cover.aseprite", "og.png");
  still("chief.aseprite", "favicon.png");
  const strip = (name, tag, to) => run("--tag", tag, name, "--sheet", join(out, to), "--sheet-type", "horizontal");
  still("home-bg.aseprite", "home/bg.png");
  still("home-street.aseprite", "home/street.png");
  strip("home-cauldron.aseprite", "boil", "home/cauldron.png");
  for (const name of files((one) => /^(slime-|chief)/.test(one))) {
    for (const tag of ["idle-down", "happy", "tired-down"]) {
      strip(name, tag, `slimes/${title(name).replace("slime-", "")}-${tag.split("-")[0]}.png`);
    }
  }
}

// 첫 화면이 미리 받을 목록도 실제 파일에서 바로 적는다.
const listed = (dir, base) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? listed(join(dir, entry.name), `${base}${entry.name}/`)
    : /\.(png|svg)$/.test(entry.name) ? [`${base}${entry.name}`] : []);
if (!process.argv.includes("--check")) {
  writeFileSync(join(art, "../app/asset-manifest.ts"), `// 첫 화면에서 미리 받아 둘 그림. 게임에 들어가서야 그림이 뜨는 일을 없앤다.
// art/build.mjs가 public의 그림을 그대로 적는다. 손으로 고치지 않는다.
export const assetManifest = [
${listed(out, "/").filter((file) => file !== "/og.png").sort().map((file) => `  ${JSON.stringify(file)},\n`).join("")}] as const;
`);
}

// ---------- 검사. 제목 글자(text, og.png)를 뺀 모든 그림의 색은 팔레트에만, 투명도는 0과 255뿐이어야 한다.
// 음식과 슬라임에는 지글거리는 칸(외톨이 점, 윤곽에서 혼자 튄 턱)도 없어야 한다.
const palette = new Set([...readFileSync(join(art, "lib.lua"), "utf8").matchAll(/ = "([0-9a-f]{6})"/g)].map(([, hex]) => hex));
const report = run("--script-param", `list=${
  ["art", "food", "stations", "slimes", "ui", "home"].flatMap((folder) =>
    readdirSync(join(out, folder)).filter((name) => name.endsWith(".png")).map((name) => join(out, folder, name)))
    .concat(join(out, "favicon.png")).join("|")
}`, "--script", join(art, "audit.lua"));
const wrong = [];
let count = 0;
for (const line of report.trim().split("\n")) {
  const [file, colors, soft, lone, bumps] = line.split("\t");
  count += 1;
  const stray = colors.split(",").filter((hex) => hex && !palette.has(hex));
  if (stray.length || Number(soft)) wrong.push(`${file.slice(out.length)}: 팔레트 밖 ${stray.length}색(${stray.slice(0, 3)}), 반투명 ${soft}칸`);
  const food = file.includes("/food/");
  if ((food || file.includes("/slimes/")) && Number(lone) || food && Number(bumps)) {
    wrong.push(`${file.slice(out.length)}: 지글거림 외톨이 ${lone}칸, 턱 ${bumps}칸`);
  }
}
if (wrong.length) {
  console.error(wrong.join("\n"));
  process.exit(1);
}
console.log(`그림 ${count}장: 팔레트 ${palette.size}색 안, 반투명 픽셀 없음, 음식과 슬라임에 지글거리는 칸 없음`);
