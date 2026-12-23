-- 화면 UI. 창틀은 24px 그림을 8px씩 잘라 늘려 쓰는 9조각이다(border-image).
local dir = app.params.dir
local lib = dofile(dir .. "/lib.lua")
local function save(name, c) lib.save(dir .. "/ui-" .. name .. ".aseprite", { { "still", 1000, { c } } }) end

-- ---------- 창틀. 가운데 8px만 늘어나고 모서리 8px은 그대로다.
-- 모서리를 r칸 굴린 네모.
local function round(c, x, y, w, h, r, color)
  for row = 0, h - 1 do
    local edge = math.min(row, h - 1 - row)
    local cut = edge < r and ({ { 1 }, { 2, 1 }, { 3, 1, 1 }, { 4, 2, 1, 1 } })[r][edge + 1] or 0
    c:rect(x + cut, y + row, w - cut * 2, 1, color)
  end
end
-- 버튼. 위는 빛을 받아 한 단계 밝고, 아래 네 줄은 두께다.
local function button(name, light, middle, face, side, deep)
  local c = lib.canvas(24, 24)
  round(c, 0, 0, 24, 24, 3, "ink"); round(c, 1, 1, 22, 22, 2, deep); round(c, 1, 1, 22, 20, 2, side)
  round(c, 1, 1, 22, 17, 2, face); round(c, 2, 2, 20, 8, 1, middle); round(c, 2, 2, 20, 5, 1, light)
  c:rect(3, 1, 18, 1, "white"); c:rect(3, 1, 18, 1, light)
  -- 못 누르는 단추에는 빛이 맺히지 않는다.
  if name ~= "button-off" then c:rect(3, 3, 3, 1, "white"); c:set(3, 4, "white"); c:set(20, 3, "white") end
  save(name, c)
end
button("button", "sand", "wheat", "honey", "oak", "wood")
button("button-go", "sprout", "leek", "lime", "leaf", "moss")
-- 다시 하기는 파랑, 나가기는 빨강. 하는 일마다 색이 달라 글자를 읽기 전에 구분된다.
button("button-retry", "aqua", "surf", "sky", "ocean", "navy")
button("button-leave", "salmon", "coral", "scarlet", "berry", "wine")
button("button-off", "slate", "slate", "slate", "coal", "coal")
-- 틀 하나. rim 밝은 테, edge 테, low 테의 그늘, fill 바탕, inner 바탕 위쪽에 지는 그늘.
local function panel(name, rim, edge, low, fill, inner)
  local c = lib.canvas(24, 24)
  round(c, 0, 0, 24, 24, 3, "ink"); round(c, 1, 1, 22, 22, 2, low); round(c, 1, 1, 21, 21, 2, edge)
  c:rect(3, 1, 17, 1, rim); c:rect(1, 3, 1, 17, rim); c:set(2, 2, rim)
  round(c, 3, 3, 18, 18, 1, fill)
  c:rect(4, 3, 16, 1, inner); c:rect(3, 4, 1, 16, inner)
  return save(name, c), c
end
panel("panel-dark", "steel", "slate", "ink", "coal", "ink")
panel("panel-board", "sand", "honey", "wood", "coal", "ink")
panel("panel-paper", "white", "honey", "oak", "cream", "sand")
panel("panel-pick", "white", "lemon", "ember", "cream", "sand")
panel("nameplate", "honey", "oak", "wood", "wood", "cocoa")
-- 대사창은 종이 위에 가는 줄을 한 번 더 두르고 귀퉁이에 점을 찍는다.
do
  local c = lib.canvas(24, 24)
  round(c, 0, 0, 24, 24, 4, "ink"); round(c, 1, 1, 22, 22, 3, "honey"); round(c, 1, 1, 22, 20, 3, "white"); round(c, 2, 2, 20, 19, 2, "cream")
  c:rect(6, 4, 12, 1, "sand"); c:rect(6, 18, 12, 1, "sand"); c:rect(4, 6, 1, 11, "sand"); c:rect(19, 6, 1, 11, "sand")
  for _, p in ipairs({ { 5, 5 }, { 18, 5 }, { 5, 17 }, { 18, 17 } }) do c:set(p[1], p[2], "honey") end
  save("panel-dialogue", c)
end
-- 화면 바탕. 밤색 체크 식탁보다. 따뜻한 주방과 종이가 그 위로 떠 보인다.
do
  local c = lib.canvas(32, 32)
  c:rect(0, 0, 32, 32, "coal")
  for y = 0, 31 do for x = 0, 31 do
    local across, down = x < 16, y < 16
    if across and down then c:set(x, y, "ink") elseif across or down then c:set(x, y, "night") end
  end end
  save("cloth", c)
end
-- 큰 창. 결이 난 나무 액자에 놋쇠 귀를 물렸다.
do
  local c = lib.canvas(48, 48)
  round(c, 0, 0, 48, 48, 3, "ink"); round(c, 1, 1, 46, 46, 2, "wood"); round(c, 1, 1, 45, 45, 2, "oak")
  c:rect(3, 1, 41, 1, "sand"); c:rect(1, 3, 1, 41, "sand"); c:rect(2, 2, 43, 1, "honey"); c:rect(2, 2, 1, 43, "honey")
  c:rect(12, 4, 24, 1, "wood"); c:rect(4, 12, 1, 24, "wood"); c:rect(12, 43, 24, 1, "wood"); c:rect(43, 12, 1, 24, "wood")
  round(c, 6, 6, 36, 36, 1, "cocoa"); c:rect(7, 7, 34, 34, "cream"); c:rect(7, 7, 34, 2, "sand"); c:rect(7, 7, 1, 34, "sand")
  for n = 0, 3 do
    local x, y = n % 2 == 0 and 0 or 38, n < 2 and 0 or 38
    round(c, x, y, 10, 10, 3, "ink"); round(c, x + 1, y + 1, 8, 8, 2, "ember"); round(c, x + 1, y + 1, 7, 7, 2, "amber")
    c:rect(x + 3, y + 1, 4, 1, "butter"); c:rect(x + 1, y + 3, 1, 4, "butter"); c:rect(x + 4, y + 4, 2, 2, "wood"); c:set(x + 4, y + 4, "cocoa")
  end
  save("frame", c)
end
-- 주문표. 집게에 물린 종이. 아래 톱니는 늘이지 않고 되풀이해 깐다.
do
  local c = lib.canvas(24, 32)
  c:rect(1, 2, 22, 27, "cream"); c:rect(1, 2, 22, 2, "white"); c:rect(22, 3, 1, 26, "sand"); c:rect(21, 27, 1, 2, "sand")
  for x = 1, 22 do c:rect(x, 29, 1, ({ 0, 1, 2, 2, 2, 2, 1, 0 })[x % 8 + 1], "sand") end
  c:outline()
  save("ticket", c)
  local clip = lib.canvas(22, 11)
  round(clip, 1, 3, 20, 7, 2, "wine"); round(clip, 1, 3, 20, 5, 2, "red"); clip:rect(3, 3, 16, 1, "coral")
  round(clip, 7, 1, 8, 5, 2, "steel"); clip:rect(9, 1, 4, 1, "mist"); clip:rect(9, 3, 4, 1, "ink"); clip:outline()
  save("clip", clip)
end
-- 설정은 가스레인지 손잡이다. 가리키면 손잡이가 돌아간다.
local function knob(name, size, angle)
  local c = lib.canvas(size, size)
  local mid, r = (size - 1) / 2, size / 2 - (size > 20 and 4 or 2)
  -- 눈금은 약불에서 센불로 간다.
  if size > 20 then
    for n, color in ipairs({ "sky", "lime", "lemon", "ember", "red" }) do
      local a = math.rad(-210 + n * 40)
      c:rect(math.floor(mid + math.cos(a) * (r + 2.4) + 0.5), math.floor(mid + math.sin(a) * (r + 2.4) + 0.5), 2, 2, color)
    end
  end
  c:ellipse(mid, mid + 1, r, r, "slate"); c:ellipse(mid, mid, r, r, "steel"); c:ellipse(mid, mid, r - 1, r - 1, "silver")
  c:ellipse(mid - 0.6, mid - 0.6, r - 2, r - 2, "mist")
  local dx, dy = math.sin(math.rad(angle)), -math.cos(math.rad(angle))
  for t = -r + 1, r - 1, 0.25 do
    for side = -1.5, 1.5, 0.5 do c:set(mid + dx * t - dy * side + 0.2, mid + dy * t + dx * side + 0.2, side > 0.6 and "steel" or "white") end
  end
  for t = r - 4, r - 1, 0.25 do for side = -0.5, 0.5, 0.5 do c:set(mid + dx * t - dy * side, mid + dy * t + dx * side, "red") end end
  c:outline()
  save(name, c)
end
knob("knob", 28, 0)
knob("knob-on", 28, 45)
knob("knob-small", 18, 0)
-- 음량 홈. 채운 만큼은 화면에서 라임색으로 칠한다.
do
  local c = lib.canvas(12, 10)
  round(c, 0, 0, 12, 10, 3, "ink"); round(c, 1, 1, 10, 8, 2, "coal"); c:rect(3, 1, 6, 1, "ink"); c:rect(3, 8, 6, 1, "slate")
  save("groove", c)
end

-- ---------- 아이콘 16px
local function icon(name, rows, key, wide, high)
  local c = lib.canvas(wide or 18, high or 18)
  c:stamp(1, 1, rows, key)
  c:outline()
  save(name, c)
end
local bolt = { ".....lll", "....lll.", "...lll..", "..llll..", ".lllllll", "....lla.", "...lla..", "..lla...", ".lla....", "la......" }
icon("energy", bolt, { l = "lemon", a = "amber" }, 10, 12)
icon("energy-off", bolt, { l = "slate", a = "coal" }, 10, 12)
icon("water", { "...a...", "...a...", "..aas..", "..ass..", ".aasss.", ".fasss.", "aafssso", "aasssso", ".asssoo", "..sooo." }, { a = "aqua", s = "sky", f = "foam", o = "ocean" }, 9, 12)
icon("flame", { "...r...", "...rr..", "..rer..", ".rreer.", ".reaer.", "rreaaer", "reayaer", "reayyer", ".rayyr.", "..rrr.." }, { r = "red", e = "ember", a = "amber", y = "butter" }, 9, 12)
-- 잎은 두 원이 겹친 자리다. 잎맥을 경계로 위가 밝다.
do
  local c = lib.canvas(12, 12)
  for y = 0, 11 do for x = 0, 11 do
    local along, across = x - y, x + y - 11
    if math.sqrt(along ^ 2 + (across + 11) ^ 2) <= 15.2 and math.sqrt(along ^ 2 + (across - 11) ^ 2) <= 15.2 then
      c:set(x, y, across == 0 and "leaf" or across < -3 and "sprout" or across < 0 and "leek" or across < 4 and "lime" or "grass")
    end
  end end
  c:outline()
  save("leaf", c)
end
save("check", lib.icon({ ".........##", "........###", ".......###.", "##....###..", "###..###...", ".######....", "..####.....", "...##......" }, "sprout", "lime", "leaf"))
-- 별과 화살표는 좌우가 꼭 맞는다.
-- 낸 주문표에 찍는 도장. 종이에 바로 찍히므로 테두리를 두르지 않는다.
do
  local c = lib.canvas(32, 32)
  c:ellipse(15.5, 15.5, 15, 15, "red"); c:ellipse(15.5, 15.5, 12.6, 12.6, nil); 
  c:line(8, 14, 13, 19, "red", 4); c:line(13, 19, 21, 9, "red", 4)
  save("stamp", c)
end
local star = {
  ".......#.......", "......###......", "......###......", ".....#####.....", "###############", "###############", ".#############.",
  "..###########..", "...#########...", "...#########...", "..###########..", "..#####.#####..", ".####.....####.", ".##.........##.",
}
save("star-on", lib.icon(star, "butter", "lemon", "amber"))
save("star-off", lib.icon(star, "steel", "slate", "coal"))
icon("link", { "......bbb.", ".....b...b", "....b....b", "..bb.b..b.", ".b...bbb..", "b..bb.....", "b...b.....", ".bbb......" }, { b = "sky" }, 12, 10)
icon("clock", { "...wwwwww...", "..wccccccw..", ".wcccrccccw.", "wccccrcccccw", "wccccrcccccw", "wccccrcccccw", "wccccrrrcccw", "wccccccccccw", "wccccccccccw", ".wccccccccw.", "..wccccccw..", "...wwwwww..." }, { w = "wood", c = "cream", r = "red" }, 14, 14)

-- ---------- 단추 아이콘 22px. 단추에서 가장 먼저 보이는 그림이라 크게 찍는다.
-- 빛은 다른 아이콘과 같다. 위 변은 밝고 아래 변은 어둡다.
save("back", lib.icon({
  ".........##.........", ".......####.........", ".....######.........", "...########.........", ".###################", "####################", "####################",
  ".###################", "...########.........", ".....######.........", ".......####.........", ".........##.........",
}, "white", "cream", "sand"))
-- 처음부터. 둥글게 돌아 제자리로 온다.
do
  local rows = {}
  for y = 0, 17 do
    local row = {}
    for x = 0, 17 do
      local far = math.sqrt((x - 10) ^ 2 + (y - 10) ^ 2)
      -- 고리에서 왼쪽 위 한 토막을 비우고, 그 끝에 45도 화살촉을 붙인다.
      local ring = far <= 7.6 and far >= 4.4 and not (x < 9 and y < 11)
      local head = x <= 8 and math.abs(y - 4) <= x - 3
      row[#row + 1] = (ring or head) and "#" or "."
    end
    rows[#rows + 1] = table.concat(row)
  end
  save("undo", lib.icon(rows, "white", "cream", "sand"))
  -- 다시 하기는 앞으로 한 바퀴 더 돈다.
  for n, row in ipairs(rows) do rows[n] = row:reverse() end
  save("retry", lib.icon(rows, "white", "cream", "sand"))
end
-- 턴 종료. 다음 칸으로 넘기는 표시다.
save("next", lib.icon({
  "##.......##.......", "###......###......", "####.....####.....", "#####....#####....", "######...######...", "#######..#######..", "########.########.", "#######..#######..",
  "######...######...", "#####....#####....", "####.....####.....", "###......###......", "##.......##.......",
}, "white", "cream", "sand"))
-- 나가기. 열린 문밖으로 나가는 화살표.
do
  local c = lib.canvas(24, 22)
  c:box(1, 1, 14, 20, "wood"); c:rect(3, 3, 10, 18, "coal"); c:fade(3, 3, 7, 17, { "wheat", "honey", "toast", "oak" }); c:rect(3, 3, 1, 17, "sand"); c:rect(7, 11, 2, 2, "cocoa")
  c:outline()
  local arrow = lib.icon({
    "......#.....", "......##....", "......###...", "#########...", "##########..", "###########.", "##########..", "#########...", "......###...", "......##....", "......#.....",
  }, "white", "cream", "sand")
  c:paste(arrow, 10, 5)
  save("exit", c)
end
-- 홈으로.
save("house", lib.icon({
  ".........##.........", ".......######.###...", ".....###########....", "...##############...", ".##################.", "####################", "...##############...",
  "...##############...", "...#####dddd#####...", "...#####dddd#####...", "...#####dddd#####...", "...#####dddd#####...",
}, "white", "cream", "sand", { d = "wood" }))

-- ---------- 소리. 켜고 끄는 단추는 받침 없이 그림만 놓는다. 켜면 색이 있고, 끄면 잿빛에 빗금이 간다.
-- 음악은 돌아가는 음반, 효과음은 울리는 종이다.
local function sound(name, paint)
  for _, on in ipairs({ true, false }) do
    local c = lib.canvas(28, 28)
    paint(c, on)
    c:outline()
    if not on then
      local slash = lib.canvas(28, 28)
      slash:line(5, 5, 20, 20, "coral", 3)
      slash:outline(); c:paste(slash, 0, 0)
    end
    save(name .. (on and "" or "-off"), c)
  end
end
sound("music", function(c, on)
  local face, light, dark = on and "violet" or "steel", on and "lilac" or "silver", on and "plum" or "slate"
  -- 이음표 하나. 머리 둘, 기둥 둘, 두꺼운 보.
  c:ellipse(7, 21.5, 4.6, 3.7, dark); c:ellipse(7, 20.5, 4.6, 3.6, face); c:ellipse(20, 18.5, 4.6, 3.7, dark); c:ellipse(20, 17.5, 4.6, 3.6, face)
  c:rect(9, 5, 3, 16, face); c:rect(22, 2, 3, 16, face)
  for col = 9, 24 do
    local top = 5 - math.floor((col - 9) * 3 / 15 + 0.5)
    c:rect(col, top, 1, 6, face); c:set(col, top, light); c:set(col, top + 5, dark)
  end
  c:rect(4, 19, 3, 1, light); c:rect(17, 16, 3, 1, light); c:rect(9, 6, 1, 14, light); c:rect(22, 8, 1, 9, light)
end)
sound("sfx", function(c, on)
  local face, light, dark = on and "amber" or "steel", on and "butter" or "silver", on and "ember" or "slate"
  -- 스피커와 퍼지는 소리 두 줄.
  c:rect(2, 10, 6, 8, face); c:rect(2, 10, 6, 1, light); c:rect(2, 17, 6, 1, dark)
  for col = 0, 6 do c:rect(8 + col, 9 - col, 1, 10 + col * 2, face); c:set(8 + col, 9 - col, light); c:set(8 + col, 18 + col, dark) end
  c:rect(13, 4, 2, 20, light); c:rect(14, 4, 1, 20, face); c:rect(13, 23, 2, 1, dark)
  if on then
    for y = 0, 27 do for x = 17, 27 do
      local dx, dy = x - 12, y - 13.5
      local far = math.sqrt(dx * dx + dy * dy)
      if math.abs(dy) <= dx * 0.9 and (far >= 5.4 and far < 8 or far >= 10.4 and far < 13) then c:set(x, y, dy < 0 and "lemon" or "gold") end
    end end
  end
end)
do
  local c = lib.canvas(18, 18)
  c:box(0, 0, 18, 18, "ink"); c:box(1, 1, 16, 16, "wine"); c:box(1, 1, 16, 14, "red"); c:rect(3, 2, 12, 1, "coral")
  c:line(5, 4, 11, 10, "white", 2); c:line(11, 4, 5, 10, "white", 2)
  save("close", c)
  save("arrow", lib.icon({
    "....#######....", "....#######....", "....#######....", "....#######....", "....#######....", "....#######....", "###############",
    ".#############.", "..###########..", "...#########...", "....#######....", ".....#####.....", "......###......", ".......#.......",
  }, "butter", "lemon", "amber"))
end
-- 커서. 2배로 내보내 32px로 쓴다. 가리킬 때는 라임 젤리 화살표, 누를 수 있으면 요리사 장갑이다.
-- 끝점은 globals.css와 KitchenScene.ts의 좌표와 맞아야 한다.
local arrow = {
  "l..........", "ll.........", "lwd........", "lwfd.......", "lwffd......", "lwfffd.....", "lfffffd....", "lffffffd...", "lfffffffd..", "lffffffffd.",
  "lffffdddddd", "lfffd......", "lffd.......", "lfd........", "ld.........",
}
local glove = {
  "...ww........", "..wwww.......", "..wwww.......", "..wwww.......", "..wwwwiww....", "..wwwwiwwiww.", "wwiwwwiwwiwww", "wwwwwwwwwwwww", "wwwwwwwwwwwwm", ".wwwwwwwwwwwm", "..wwwwwwwwwm.", "...wwwwwwmm..",
  "...cccccccr..", "...rrrrrrrr..",
}
local function cursor(name, rows, key, badge, tint)
  local c = lib.canvas(17, 17)
  c:stamp(1, 1, rows, key)
  c:outline()
  if badge then
    local b = lib.canvas(17, 17)
    b:stamp(10, 10, badge, tint); b:outline(); c:paste(b, 0, 0)
  end
  save(name, c)
end
local cloth = { w = "white", m = "mist", i = "ink", c = "coral", r = "red" }
cursor("cursor", arrow, { l = "sprout", f = "lime", d = "leaf", w = "white" })
cursor("cursor-hand", glove, cloth)
cursor("cursor-energy", glove, cloth, { "...ll", "..ll.", ".llll", "..ll.", ".ll..", ".l..." }, { l = "lemon" })
cursor("cursor-deny", arrow, { l = "mist", f = "silver", d = "steel", w = "white" }, { ".rrrr.", "rwrrrr", "rrwrrr", "rrrwrr", "rrrrwr", ".rrrr." }, { r = "red", w = "white" })

-- ---------- 첫 화면의 가마솥은 끓는다.
do
  local boil = {}
  for at = 1, 6 do
    local k = lib.canvas(88, 78)
    k:ellipse(43.5, 44, 38, 30, "coal"); k:ellipse(38, 38, 28, 20, "slate"); k:ellipse(27, 32, 8, 5, "steel"); k:ellipse(24, 30, 3, 2, "silver")
    k:rect(4, 14, 80, 10, "coal"); k:rect(6, 12, 76, 4, "slate"); k:rect(8, 13, 72, 1, "steel")
    k:ellipse(43.5, 15, 36, 4, "leaf"); k:ellipse(43.5, 14.5, 33, 3, "lime")
    for n, p in ipairs({ { 20, 14, 5 }, { 35, 13, 7 }, { 52, 14, 5 }, { 66, 13, 6 } }) do
      local r = p[3] * math.abs(math.sin((at + n * 1.7) / 6 * math.pi))
      if r > 1 then k:ellipse(p[1], p[2] - r * 0.4, r, r, "lime"); k:ellipse(p[1] - r * 0.3, p[2] - r * 0.8, r * 0.35, r * 0.35, "sprout") end
    end
    for n = 0, 2 do local y = 10 - (at * 2 + n * 4) % 12; k:rect(26 + n * 18, y + 1, 2, 2, "sprout") end
    k:rect(12, 70, 8, 6, "coal"); k:rect(68, 70, 8, 6, "coal")
    for x = 24, 63 do local high = 3 + math.floor(5 * math.abs(math.sin(x * 0.5 + at * 1.2))); k:rect(x, 77 - high, 1, high, "ember"); k:rect(x, 77 - high // 2, 1, high // 2, "lemon") end
    k:outline()
    boil[at] = k
  end
  lib.save(dir .. "/home-cauldron.aseprite", { { "boil", 150, boil } })
end
