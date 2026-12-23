-- 바닥·벽·설비. 설비는 모두 같은 조리대에서 시작한다. 윗면(22px)과 앞면(10px)이
-- 보이는 시점이고, 캔버스는 칸보다 8px 높아 위로 솟은 부분이 뒤 칸을 가린다.
local dir = app.params.dir
local lib = dofile(dir .. "/lib.lua")
app.params.library = "1"
local food = dofile(dir .. "/food.lua")
local TOP, HIGH = 8, 40

-- 조리대 몸통. tone: 윗면·윗면 빛·윗면 결·앞면·앞면 그늘
local woodTone = { "honey", "sand", "oak", "oak", "wood" }
local steelTone = { "silver", "mist", "steel", "steel", "slate" }
local function counter(wide, tone)
  local c = lib.canvas(wide * 32, HIGH)
  local w = wide * 32
  c:box(1, TOP + 1, w - 2, 30, tone[4])
  c:box(1, TOP + 1, w - 2, 22, tone[1])
  c:rect(2, TOP + 1, w - 4, 1, tone[2]); c:rect(1, TOP + 2, 1, 19, tone[2])
  c:rect(1, TOP + 22, w - 2, 1, tone[5])
  c:rect(1, TOP + 28, w - 2, 2, tone[5])
  return c
end
local function wooden(wide)
  local c = counter(wide, woodTone)
  -- 한 장짜리 상판과 처마 아래로 이어지는 그늘. 앞면은 쪼개지 않는다.
  local w = wide * 32
  c:fade(2, TOP + 2, w - 4, 19, { "wheat", "honey", "honey", "toast" })
  c:rect(1, TOP + 21, w - 2, 1, "sand")
  c:rect(1, TOP + 22, w - 2, 2, "wood")
  c:fade(1, TOP + 24, w - 2, 6, { "oak", "oak", "russet" })
  c:rect(2, TOP + 30, w - 4, 1, "cocoa")
  return c
end
local function steely(wide)
  local c = counter(wide, steelTone)
  c:rect(4, TOP + 25, wide * 32 - 8, 1, "silver")
  return c
end
local function done(c) c:outline(); return c end
local function still(name, make) return { name, 1000, { make } } end
local function save(name, clips) lib.save(dir .. "/" .. name .. ".aseprite", clips) end

-- ---------- 바닥과 벽
local function floorTile(at)
  local c = lib.canvas(32, 32)
  local tones = { { "floor1", "floor2" }, { "floor2", "floor1" }, { "floor2", "floor2" }, { "floor1", "floor1" } }
  for row = 0, 1 do
    local y = row * 16
    local split = (at * 11 + row * 17) % 24 + 4
    c:rect(0, y, 32, 16, tones[at][row + 1])
    c:rect(0, y + 15, 32, 1, "floor3")
    c:rect(split, y, 1, 15, "floor3")
    if row == 1 then c:rect((split + 9) % 26, y + 6, 5, 1, tones[at][row + 1] == "floor1" and "floor2" or "floor1") end
  end
  return c
end
-- 벽이 두 칸 높이로 보이는 곳의 위 칸. 널판 없이 회벽만 이어진다.
local function wallHigh()
  local c = lib.canvas(32, 32)
  c:rect(0, 0, 32, 32, "plaster")
  c:rect(4, 16, 4, 1, "plaster2"); c:rect(19, 24, 5, 1, "plaster2")
  return c
end
-- 회벽 아래에 두른 얇은 몰딩. 세로 이음새가 없고 바닥·나무 상판과 색을 나눈다.
local function wallFace(kind)
  local c = wallHigh()
  c:rect(0, 24, 32, 8, "plaster2")
  c:rect(0, 25, 32, 1, "plaster")
  c:rect(0, 30, 32, 2, "slate")
  if kind == "window" then
    -- 노을이 비치는 양쪽 창. 앞쪽 재료보다 한 톤 낮춘다.
    c:box(3, 1, 26, 23, "plaster2")
    c:box(4, 1, 24, 21, "cocoa"); c:rect(6, 3, 20, 17, "honey")
    c:rect(6, 8, 20, 12, "sand"); c:ellipse(19, 11, 3, 3, "cream")
    c:ellipse(11, 19, 6, 5, "leaf", function(x,y) return x >= 6 and y < 20 end)
    c:ellipse(21, 20, 8, 4, "moss", function(x,y) return x < 26 and y < 20 end)
    c:rect(15, 3, 2, 17, "wood"); c:rect(6, 10, 20, 1, "wood")
    for i = 0, 3 do
      c:rect(6 + i, 3, 1, 14 - i * 3, i == 1 and "coral" or "wine")
      c:rect(25 - i, 3, 1, 14 - i * 3, i == 1 and "coral" or "wine")
    end
    c:rect(2, 21, 28, 2, "wood"); c:rect(2, 21, 28, 1, "oak")
  elseif kind == "shelf" then
    c:rect(4, 15, 24, 2, "oak"); c:rect(4, 17, 24, 1, "bark")
    c:box(6, 9, 5, 6, "coral"); c:rect(6, 9, 5, 1, "sand"); c:box(13, 7, 5, 8, "sky"); c:rect(13, 7, 5, 2, "sand"); c:box(20, 10, 6, 5, "lime"); c:rect(20, 10, 6, 1, "sand")
  elseif kind == "menu" then
    c:box(6, 5, 20, 14, "oak"); c:rect(8, 7, 16, 10, "moss"); c:rect(10, 9, 7, 1, "foam"); c:rect(10, 11, 10, 1, "foam"); c:rect(10, 13, 5, 1, "amber"); c:rect(19, 13, 3, 1, "amber")
  elseif kind == "herbs" then
    c:rect(4, 8, 24, 1, "bark")
    for _, x in ipairs({ 7, 14, 21 }) do c:rect(x + 1, 9, 1, 3, "wood"); c:ellipse(x + 1, 14, 2.6, 3.4, x == 14 and "lime" or "leaf"); c:rect(x, 12, 1, 2, "sprout") end
  end
  return c
end
-- 아래쪽 구석. 설비가 없는 자리를 화분으로 채운다.
local function plant()
  local c = floorTile(2)
  local p = lib.canvas(32, 32)
  for _, leaf in ipairs({ { 9, 12, 4, 6, "leaf" }, { 22, 12, 4, 6, "leaf" }, { 12, 7, 4, 6, "grass" }, { 19, 7, 4, 6, "grass" }, { 15.5, 12, 5, 6, "lime" } }) do p:ellipse(leaf[1], leaf[2], leaf[3], leaf[4], leaf[5]) end
  p:rect(14, 9, 1, 8, "sprout"); p:rect(11, 5, 1, 4, "lime"); p:rect(20, 5, 1, 4, "lime")
  p:rect(8, 18, 16, 3, "ember"); p:rect(8, 18, 16, 1, "amber"); p:rect(10, 21, 12, 7, "coral"); p:rect(10, 21, 2, 7, "ember"); p:rect(20, 21, 2, 7, "red")
  p:outline()
  c:paste(p, 0, 0)
  return c
end
save("tiles", {
  still("plant", plant()),
  still("floor-0", floorTile(1)), still("floor-1", floorTile(2)), still("floor-2", floorTile(3)), still("floor-3", floorTile(4)),
  still("wall-high", wallHigh()), still("wall", wallFace()), still("window", wallFace("window")), still("shelf", wallFace("shelf")),
  still("menu", wallFace("menu")), still("herbs", wallFace("herbs")),
})
local lantern = {}
for at = 1, 4 do
  local c = lib.canvas(16, 24)
  c:rect(7, 0, 2, 6, "slate"); c:rect(4, 6, 8, 2, "slate"); c:box(4, 8, 8, 9, "amber"); c:rect(4, 17, 8, 2, "slate")
  local f = ({ { 7, 11, 2, 4 }, { 7, 10, 2, 5 }, { 6, 11, 3, 4 }, { 7, 12, 2, 3 } })[at]
  c:rect(5, 9, 6, 7, "lemon"); c:rect(f[1], f[2], f[3], f[4], "white")
  lantern[at] = done(c)
end
save("lantern", { { "glow", 180, lantern } })

-- ---------- 조리대
-- 테이블에는 받침 천을 깔아 물건을 놓는 자리임을 알린다.
local tabletop = wooden(1)
tabletop:box(5, TOP + 4, 22, 15, "oak"); tabletop:box(5, TOP + 3, 22, 15, "sand"); tabletop:fade(6, TOP + 3, 20, 14, { "cream", "vanilla", "vanilla", "sand", "sand" })
tabletop:box(8, TOP + 6, 16, 9, "wheat"); tabletop:box(9, TOP + 7, 14, 7, "sand"); tabletop:rect(10, TOP + 7, 12, 3, "vanilla")
save("station-table", { still("idle", done(tabletop)) })

local board = wooden(1)
board:box(4, TOP + 3, 24, 17, "ocean"); board:box(4, TOP + 3, 24, 15, "sky"); board:fade(5, TOP + 3, 22, 14, { "aqua", "surf", "sky", "sky", "sky", "brook", "brook" }); board:rect(7, TOP + 9, 1, 3, "navy")
local function knife(x, y, up)
  local c = lib.canvas(32, HIGH)
  if up then
    c:rect(x + 9, y - 4, 7, 3, "cocoa"); c:set(x + 11, y - 3, "sand"); c:set(x + 14, y - 3, "sand")
    c:poly({ { x - 4, y - 3 }, { x + 8, y - 5 }, { x + 8, y + 1 }, { x - 2, y + 1 } }, "mist"); c:line(x - 4, y - 3, x + 8, y - 5, "white"); c:rect(x - 2, y + 1, 10, 1, "silver")
  else
    c:rect(x + 9, y, 7, 3, "cocoa"); c:set(x + 11, y + 1, "sand"); c:set(x + 14, y + 1, "sand")
    c:rect(x - 3, y - 1, 12, 5, "mist"); c:set(x - 3, y - 1, nil); c:rect(x - 2, y - 1, 11, 1, "white"); c:rect(x - 3, y + 3, 12, 1, "silver")
  end
  return done(c)
end
local withKnife = lib.canvas(32, HIGH)
withKnife:paste(done(board), 0, 0)
withKnife:paste(knife(13, 21), 0, 0)
save("station-stove", { still("idle", done(board)), still("icon", withKnife) })
-- 내려찍을 때마다 칼이 옆으로 옮겨 간다.
save("knife", {
  still("rest", knife(13, 26)),
  { "chop", 55, { knife(13, 13, true), knife(13, 21), knife(10, 12, true), knife(10, 21), knife(7, 13, true), knife(7, 21), knife(11, 18, true), knife(13, 26) } },
})

-- 화덕. 벽돌 몸통, 앞은 불구멍, 위는 석쇠다.
local function oven(at, hot)
  local c = counter(1, { "slate", "steel", "coal", "coral", "wine" })
  c:fade(2, TOP + 2, 28, 28, { "coral", "coral", "coral", "coral", "scarlet", "scarlet", "red" }); c:rect(1, TOP + 2, 1, 28, "coral"); c:rect(30, TOP + 2, 1, 28, "scarlet"); c:rect(2, TOP + 1, 28, 1, "salmon")
  -- 줄눈은 벽돌보다 한 톤만 짙게, 크게 나눈다.
  c:rect(1, TOP + 22, 30, 1, "berry"); c:rect(1, TOP + 26, 8, 1, "berry"); c:rect(23, TOP + 26, 8, 1, "berry"); c:rect(5, TOP + 23, 1, 3, "berry"); c:rect(26, TOP + 23, 1, 3, "berry")
  c:box(4, TOP + 4, 24, 16, "ink")
  -- 숯불은 아래에서 위로 사그라든다. 너울거리는 높이만 바뀐다.
  local glow = hot and { "butter", "lemon", "gold", "amber", "glaze", "ember", "rust", "red", "berry", "wine" } or { "amber", "ember", "rust", "red", "berry", "wine" }
  for x = 5, 26 do
    local lift = 2 + (hot and 5 or 1) + math.floor(1.6 * math.sin(x * 0.5 + at * math.pi / 2) + 0.5)
    for y = 0, 13 do
      local step = y < lift - 4 and 1 or y - lift + 5
      if glow[step] then c:set(x, TOP + 18 - y, glow[step]) end
    end
  end
  for x = 8, 23, 5 do c:rect(x, TOP + 5, 1, 14, "steel") end
  c:rect(5, TOP + 9, 22, 1, "silver"); c:rect(5, TOP + 10, 22, 1, "steel")
  -- 불구멍
  c:box(10, TOP + 23, 12, 7, "ink")
  local flame = ({ { 2, 4, 3, 5, 3 }, { 3, 5, 4, 3, 4 }, { 4, 3, 5, 4, 2 }, { 3, 4, 3, 5, 4 } })[at]
  for n, high in ipairs(flame) do
    high = hot and high + 1 or high - 1
    c:rect(9 + n * 2, TOP + 30 - high, 2, high, "ember"); if high > 2 then c:rect(9 + n * 2, TOP + 32 - high, 2, high - 2, "lemon") end
  end
  -- 굴뚝
  c:rect(22, 3, 8, 7, "coral"); c:rect(28, 3, 2, 7, "scarlet"); c:rect(22, 6, 8, 1, "berry"); c:box(21, 0, 10, 3, "steel"); c:rect(22, 0, 8, 1, "silver")
  return done(c)
end
local function four(make, ...) local out = {}; for at = 1, 4 do out[at] = make(at, ...) end; return out end
save("station-oven", { { "idle", 170, four(oven) }, { "work", 80, four(oven, true) } })

-- 튀김기. 기름 솥에 철망을 담그고 손잡이를 앞으로 뺐다. 뒤판이 솟아 화면처럼 보이지 않는다.
local function fryer(at, hot)
  local c = steely(1)
  c:box(2, 2, 28, 10, "steel"); c:rect(3, 2, 26, 1, "mist"); c:rect(2, 3, 1, 8, "silver")
  c:rect(6, 5, 3, 2, hot and "red" or "leaf"); c:set(6, 5, "white")
  c:rect(12, 5, 14, 2, "coal"); c:rect(13, 5, hot and 11 or 5, 2, hot and "ember" or "amber")
  -- 솥과 기름
  c:box(2, TOP + 1, 28, 19, "slate"); c:rect(3, TOP + 1, 26, 1, "silver")
  c:box(4, TOP + 3, 24, 16, "rust"); c:fade(5, TOP + 4, 22, 14, { "ember", "glaze", "amber", "amber", "gold" })
  -- 철망
  c:fade(8, TOP + 5, 16, 11, { "rust", "ember", "glaze" })
  for x = 11, 20, 3 do c:rect(x, TOP + 5, 1, 11, "silver") end
  c:rect(8, TOP + 8, 16, 1, "mist"); c:rect(8, TOP + 12, 16, 1, "silver")
  c:rect(8, TOP + 4, 16, 1, "white"); c:rect(7, TOP + 5, 1, 11, "mist"); c:rect(24, TOP + 5, 1, 11, "silver"); c:rect(8, TOP + 16, 16, 1, "silver")
  -- 끓는 거품. 쉬는 동안에는 하나씩만 오른다.
  local spots = { { 5, 9 }, { 25, 11 }, { 12, 6 }, { 19, 10 }, { 10, 13 }, { 16, 7 }, { 22, 13 }, { 5, 13 }, { 14, 11 } }
  for n, p in ipairs(spots) do
    if hot or n <= 2 then
      local grow = (n + at) % 4
      if grow == 1 then c:set(p[1], TOP + p[2], "butter")
      elseif grow == 2 then c:rect(p[1], TOP + p[2] - 1, 2, 2, "lemon"); c:set(p[1], TOP + p[2] - 1, "white")
      elseif grow == 3 and hot then c:set(p[1] - 1, TOP + p[2] - 1, "white"); c:set(p[1] + 2, TOP + p[2] - 1, "white") end
    end
  end
  -- 손잡이
  c:rect(15, TOP + 17, 2, 4, "mist"); c:box(13, TOP + 20, 6, 10, "ink"); c:rect(14, TOP + 21, 4, 8, "red"); c:rect(14, TOP + 21, 1, 8, "coral"); c:rect(15, TOP + 27, 2, 1, "wine")
  return done(c)
end
save("station-fryer", { { "idle", 260, four(fryer) }, { "work", 90, four(fryer, true) } })

-- 믹서기. 병 속이 단계를 그대로 보여 준다.
local tints = { banana = { "lemon", "butter", "amber" }, strawberry = { "rose", "blush", "red" } }
local function blender(fruit, stage, at)
  local c = wooden(1)
  c:box(8, TOP + 13, 16, 9, "mist"); c:rect(9, TOP + 13, 14, 1, "white"); c:rect(8, TOP + 19, 16, 2, "silver")
  c:rect(11, TOP + 16, 2, 2, "red"); c:rect(15, TOP + 16, 2, 2, "amber"); c:rect(19, TOP + 16, 2, 2, "leaf")
  c:box(8, 2, 16, 19, "surf"); c:rect(9, 4, 14, 15, "foam"); c:rect(20, 4, 3, 15, "aqua"); c:rect(24, 6, 3, 1, "mist"); c:rect(26, 7, 1, 7, "mist"); c:rect(24, 14, 3, 1, "mist")
  c:box(8, 0, 16, 3, "slate"); c:rect(14, 0, 4, 1, "steel")
  if fruit then
    local tint = tints[fruit]
    if stage == "water" then c:rect(9, 7, 14, 12, "sky"); c:rect(9, 7, 14, 1, "aqua") end
    if stage == "done" or stage == "spin" then
      local dip = stage == "spin" and ({ 0, 2, 0, 1 })[at] or 0
      c:rect(9, 7, 14, 12, tint[1]); c:rect(9, 7, 14, 1, tint[2]); c:rect(10 + dip, 9, 2, 6, tint[2]); c:rect(19 - dip, 12, 2, 4, tint[3])
      if stage == "spin" then
        c:rect(14 - dip, 5, 5, 3, tint[1]); c:rect(15, 5 + dip, 2, 1, tint[2]); c:rect(11, 11 + dip, 9, 1, "white"); c:rect(13, 14 - dip, 7, 1, tint[3])
      end
    else
      for n, p in ipairs({ { 10, 14 }, { 14, 15 }, { 18, 14 }, { 12, 11 }, { 16, 12 } }) do
        local lift = stage == "water" and -(n % 3) or 0
        c:rect(p[1], p[2] + lift, 4, 3, tint[1]); c:set(p[1], p[2] + lift, tint[2]); c:set(p[1] + 3, p[2] + 2 + lift, tint[3])
      end
    end
  end
  c:rect(10, 5, 1, 9, "white")
  c:outline()
  if stage == "spin" and at % 2 == 0 then
    -- 돌아가는 동안 병이 한 칸씩 떤다.
    local shaken = lib.canvas(32, HIGH)
    for y = 0, HIGH - 1 do for x = 0, 31 do if c:filled(x, y) then shaken.image:drawPixel(math.min(31, y < 21 and x + 1 or x), y, c:get(x, y)) end end end
    return shaken
  end
  return c
end
local blends = { still("empty", blender()) }
for fruit in pairs(tints) do
  blends[#blends + 1] = still(fruit .. "-needs-water", blender(fruit, "fruit"))
  blends[#blends + 1] = still(fruit .. "-ready", blender(fruit, "water"))
  blends[#blends + 1] = still(fruit .. "-done", blender(fruit, "done"))
  blends[#blends + 1] = { fruit .. "-spin", 60, four(function(at) return blender(fruit, "spin", at) end) }
end
save("station-blender", blends)

-- 제출대. 천을 깐 긴 카운터와 종.
local function submission(tilt)
  local c = wooden(2)
  c:rect(4, TOP + 2, 56, 19, "cream"); c:rect(4, TOP + 2, 56, 1, "white")
  c:rect(4, TOP + 5, 56, 1, "red"); c:rect(4, TOP + 17, 56, 1, "red")
  c:rect(4, TOP + 18, 56, 2, "vanilla"); c:rect(4, TOP + 20, 56, 1, "sand"); c:fade(4, TOP + 21, 56, 3, { "cream", "vanilla" }); c:rect(4, TOP + 24, 56, 1, "red")
  c:ellipse(16, TOP + 11, 9, 4.6, "sand"); c:ellipse(16, TOP + 11, 7.6, 3.6, "cream")
  local x = 46 + tilt
  c:rect(40, TOP + 15, 16, 2, "wood")
  c:ellipse(x + 2, TOP + 14, 6, 6, "amber", function(_, y) return y <= TOP + 14 end)
  if tilt ~= 0 then
    for _, side in ipairs({ -1, 1 }) do
      c:line(x + 2 + side * 8, TOP + 9, x + 2 + side * 10, TOP + 6, "wood")
      c:rect(x + 1 + side * 10, TOP + 12, 3, 1, "ember")
    end
  end
  c:rect(45 + tilt, TOP + 9, 2, 4, "butter"); c:rect(47 + tilt, TOP + 6, 2, 2, "honey"); c:rect(42, TOP + 14, 12, 1, "honey")
  return done(c)
end
save("station-submission", { still("idle", submission(0)), { "work", 70, { submission(-1), submission(1), submission(-1), submission(1), submission(0) } } })

-- 소각로. 노란 줄무늬 아가리 속에 잔불이 깔려 있고, 쌓인 만큼 자루가 올라온다.
local function bag(x, y)
  local c = lib.canvas(32, HIGH)
  c:ellipse(x, y, 5.4, 4, "slate"); c:ellipse(x - 0.5, y - 0.5, 4.8, 3.4, "steel"); c:ellipse(x - 1, y - 1, 3, 2, "silver"); c:rect(x - 1, y - 5, 2, 2, "steel"); c:rect(x - 2, y - 6, 4, 1, "steel")
  c:outline()
  return c
end
local function incinerator(count, burn)
  local c = counter(1, { "slate", "steel", "coal", "coal", "ink" })
  c:box(3, TOP + 3, 26, 17, "amber")
  for x = 3, 28 do for y = TOP + 3, TOP + 19 do if c:get(x, y) and (x + y) % 8 < 4 then c:set(x, y, "coal") end end end
  c:box(5, TOP + 5, 22, 13, "ink")
  c:fade(6, TOP + 13, 20, 5, { "wine", "berry", "red", "rust" })
  -- 먼저 온 자루가 앞에 놓이도록 뒤에서부터 그린다.
  local spots = { { 16, 13 }, { 9, 12 }, { 22, 12 }, { 12, 4 }, { 20, 4 } }
  for n = count, 1, -1 do c:paste(bag(spots[n][1], TOP + spots[n][2]), 0, 0) end
  if burn then
    for x = 6, 25 do
      local high = 6 + math.floor(3 * math.sin(x * 0.55 + burn * math.pi / 2) + 0.5)
      c:fade(x, TOP + 17 - high, 1, high + 1, { "red", "ember", "glaze", "amber", "lemon" })
    end
  end
  -- 앞문. 창살 사이로 불빛이 샌다.
  c:box(7, TOP + 23, 19, 7, "ink"); c:rect(8, TOP + 24, 17, 5, burn and "ember" or "wine"); c:rect(8, TOP + 27, 17, 2, burn and "lemon" or "red")
  for x = 10, 22, 3 do c:rect(x, TOP + 24, 1, 5, "slate") end
  return done(c)
end
local piles = {}
for count = 0, 5 do piles[#piles + 1] = still(tostring(count), incinerator(count)) end
piles[#piles + 1] = { "work", 80, four(function(at) return incinerator(0, at) end) }
save("station-trash", piles)

-- 그릇은 개수만큼 쌓인다.
local function stack(c, x, bottom, count, dirty)
  for n = 0, count - 1 do
    local y = bottom - n * 3
    c:ellipse(x, y + 1, 11, 4.4, "steel"); c:ellipse(x, y, 11, 4.4, "mist"); c:ellipse(x - 0.5, y - 0.4, 10, 4, "pearl"); c:ellipse(x - 1, y - 1, 9, 3.4, "white")
  end
  if count > 0 then
    local y = bottom - (count - 1) * 3 - 1
    -- 가장자리보다 우묵한 가운데
    c:ellipse(x, y, 7, 2, "mist"); c:ellipse(x + 0.5, y + 0.5, 6, 1.4, "foam")
    if dirty then
      c:rect(x - 3.5, y - 1, 7, 1, "oak"); c:rect(x - 5.5, y, 10, 1, "honey"); c:rect(x - 2.5, y + 1, 5, 1, "honey")
    end
  end
end
-- 비었을 때 접시가 놓일 자리를 알리는 둥근 자국.
local function trace(c, tone, floor)
  c:ellipse(15.5, TOP + 11, 9, 4.6, tone); c:ellipse(15.5, TOP + 11, 7.6, 3.4, floor)
end
local racks, returns = {}, {}
for count = 0, 5 do
  local rack = wooden(1)
  rack:box(3, TOP + 3, 26, 17, "wood"); rack:rect(5, TOP + 5, 22, 13, "cocoa"); trace(rack, "wood", "cocoa")
  stack(rack, 15.5, TOP + 14, count)
  racks[#racks + 1] = still(tostring(count), done(rack))
  local tray = steely(1)
  tray:box(3, TOP + 3, 26, 17, "coal"); tray:box(4, TOP + 4, 24, 15, "slate"); trace(tray, "steel", "slate")
  tray:rect(12, TOP + 10, 5, 1, "oak"); tray:rect(14, TOP + 11, 5, 1, "oak"); tray:rect(18, TOP + 9, 2, 1, "oak")
  stack(tray, 15.5, TOP + 14, count, true)
  returns[#returns + 1] = still(tostring(count), done(tray))
end
save("station-dish-rack", racks)
save("station-dish-return", returns)

local function washer(at, busy)
  local c = steely(2)
  c:box(3, TOP + 3, 26, 17, "slate"); for y = TOP + 5, TOP + 17, 3 do c:rect(5, y, 22, 1, "steel") end
  c:box(34, TOP + 3, 26, 17, "slate"); c:box(36, TOP + 5, 22, 13, "ocean"); c:fade(37, TOP + 7, 20, 11, { "azure", "brook", "sky", "sky" })
  for n = 0, 2 do c:rect(38 + (n * 7 + at * 2) % 17, TOP + 9 + n * 3, 4, 1, "aqua") end
  if busy then
    for n, p in ipairs({ { 38, 9 }, { 44, 14 }, { 50, 8 }, { 54, 13 }, { 41, 15 }, { 48, 11 } }) do
      local r = (n + at) % 3 + 1
      c:ellipse(p[1], TOP + p[2], r, r, "foam"); c:set(p[1], TOP + p[2] - 1, "white")
    end
  end
  c:rect(45, 2, 4, 2, "mist"); c:rect(45, 3, 2, 9, "silver"); c:rect(49, 3, 2, 4, "silver"); c:rect(43, 10, 6, 2, "silver"); c:rect(42, 4, 2, 2, "red"); c:rect(52, 4, 2, 2, "sky")
  if busy then c:rect(49, 7, 2, 5, at % 2 == 0 and "aqua" or "foam") end
  return done(c)
end
save("station-washer", { { "idle", 240, four(washer) }, { "work", 90, four(washer, true) } })

-- 재료 상자. 재료 그림을 그대로 담아 무엇이 들었는지 읽힌다.
for _, name in ipairs({ "potato", "carrot", "cabbage", "banana", "strawberry", "mushroom" }) do
  local c = lib.canvas(32, HIGH)
  c:box(1, TOP + 1, 30, 30, "wood"); c:box(1, TOP + 1, 30, 20, "oak"); c:fade(4, TOP + 4, 24, 16, { "bark", "bark", "cocoa" })
  local item, edge = food[name]()
  item:tidy(); item:outline(edge)
  c:paste(item, 3, 5)
  -- 앞 널은 재료 위를 덮는다.
  c:box(1, TOP + 19, 30, 12, "oak"); c:fade(1, TOP + 20, 30, 4, { "toast", "oak" }); c:rect(2, TOP + 19, 28, 1, "sand"); c:rect(1, TOP + 24, 30, 1, "wood"); c:rect(1, TOP + 29, 30, 1, "wood")
  c:rect(3, TOP + 20, 3, 10, "honey"); c:rect(26, TOP + 20, 3, 10, "honey"); for _, x in ipairs({ 4, 27 }) do c:rect(x, TOP + 21, 1, 2, "wood"); c:rect(x, TOP + 26, 1, 2, "wood") end
  save("station-" .. name .. "-box", { still("idle", done(c)) })
end
