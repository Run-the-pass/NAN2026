-- 슬라임 다섯. 몸은 식으로 그려 눌림과 늘어남이 픽셀 단위로 이어지고, 겉모습은
-- 머리 모양과 눈매, 움직이는 박자로 나눈다.
--   물 퐁당이: 물방울처럼 끝이 말린 머리, 몸속에서 공기 방울이 오른다.
--   불 이글이: 정수리가 그대로 불꽃이다. 눈썹을 치켜올린다.
--   번개 번쩍이: 정전기로 선 머리와 번개 무늬.
--   땅 푸름이: 이끼 모자에 새싹. 졸린 눈으로 느긋하다.
--   점장: 몸보다 큰 요리사 모자를 눈까지 눌러 썼다. 끝이 말려 올라간 콧수염, 나비넥타이. 코는 없다.
--
-- 몸은 젤리다. 빛이 속을 지나가므로 고체와 반대로 칠한다. 둘레와 정수리는 진하고,
-- 빛이 모이는 아래 속이 가장 밝다. 왼쪽 위에는 유리 같은 흰 반사광이 또렷하게 앉고,
-- 바닥에 닿은 발은 눌어붙은 듯 퍼진다.
-- 움직임은 바닥에 붙어 출렁인다. 아래에서 생긴 물결이 위로 올라가고 머리 장식은 더 늦다.
local lib = dofile(app.params.dir .. "/lib.lua")
local SIZE, FOOT, MID = 40, 37, 19.5
local WIDE, HIGH = 30, 22
-- 점장은 모자가 커서 캔버스를 위로 20칸, 양옆으로 10칸 넓힌다. SlimeSprite.tsx의 배율과 같다.
local TALL = 60

-- 몸은 둘레(1)에서 아래 속(5)으로 갈수록 밝다. 이웃한 색끼리 가까워서 층이 부드럽게 넘어간다.
-- edge는 윤곽선, shine은 바닥 쪽에 맺힌 빛이다.
local kinds = {
  water = { edge = "navy", "azure", "brook", "sky", "surf", "aqua", shine = "foam", cheek = "lilac" },
  fire = { edge = "wine", "coral", "flame", "ember", "glaze", "amber", shine = "lemon", cheek = "red" },
  lightning = { edge = "cocoa", "amber", "gold", "lemon", "straw", "butter", shine = "white", cheek = "ember" },
  earth = { edge = "pine", "leaf", "fern", "grass", "grass", "clover", shine = "sprout", cheek = "rose" },
  chief = { edge = "pine", "grass", "clover", "lime", "leek", "sprout", shine = "butter", cheek = "rose" },
}

-- 몸통 옆선. h는 바닥 0 → 정수리 1.
local function profile(h)
  local up = math.max(0, (h - 0.26) / 0.74)
  return (1 - up ^ 2.15) ^ 0.52 * (h < 0.26 and 0.95 + 0.05 * h / 0.26 or 1)
end

-- 줄마다 왼쪽 끝과 오른쪽 끝을 구한다. 물결 때문에 한 줄만 튀어나오거나 파이면 고른다.
local function silhouette(p, high, wide)
  local left, right, middle, half = {}, {}, {}, {}
  for row = 0, high - 1 do
    local h = (high - row - 0.5) / high
    local reach = wide / 2 * profile(h) * (1 + p.bulge * math.sin(p.phase - h * 4.2))
    local cx = MID + p.lean * h ^ 1.4 + p.wave * h * math.sin(p.phase - h * 2.6)
    -- 바닥에 닿은 줄은 방울지며 퍼진다. 옆으로 갈 때는 뒤로 꼬리가 끌린다.
    local foot = ({ [high - 1] = 1, [high - 2] = 2, [high - 3] = 1 })[row] or 0
    local drag = p.tail > 0 and math.max(0, p.tail * (1 - (high - 1 - row) / 5)) or 0
    if p.tail > 0 then cx, reach = cx + 1, reach * 0.93 end
    left[row] = math.ceil(cx - reach - foot - drag)
    right[row] = math.floor(cx + reach + foot)
    middle[row], half[row] = cx, reach
  end
  for _, edge in ipairs({ left, right }) do
    for row = 1, high - 2 do
      if edge[row - 1] == edge[row + 1] then edge[row] = edge[row - 1] end
    end
  end
  return left, right, middle, half
end

local stamps = {}
-- 물: 정수리가 그대로 솟아 물방울 끝이 된다. 폭이 몸통 첫 줄로 고르게 이어져야 얹은 모자처럼 보이지 않는다.
function stamps.water(c, x, y, p, k)
  local half = { 0.6, 1.1, 1.7, 2.2, 2.8, 3.5, 4.3, 5.2 }
  for at, reach in ipairs(half) do
    local bend = ((8 - at) / 7) ^ 1.6
    local cx = x + (2.6 + p.sway * 1.4) * bend
    for col = math.ceil(cx - reach), math.floor(cx + reach) do
      local deep = reach - math.abs(col - cx)
      c:set(col, y + at - 8, deep > 2.2 and k[3] or deep > 1.2 and k[2] or k[1])
    end
  end
  c:rect(x - 3, y + 1, 7, 3, k[3])
  c:rect(x - 1, y - 3, 1, 3, k.shine)
end
-- 불: 굵은 불꽃 세 갈래. 갈래마다 겉·중간·속을 겹쳐 그리고, 박자에 따라 키와 휘는 쪽이 바뀐다.
function stamps.fire(c, x, y, p, k)
  local beat = p.tick % 4 + 1
  local tongues = {
    { -5, 3, ({ 6, 5, 7, 6 })[beat], ({ -1.5, -1, -1.5, -2 })[beat] },
    { 5, 3, ({ 6, 7, 6, 5 })[beat], ({ 1.5, 2, 1.5, 1 })[beat] },
    { 0, 4.2, ({ 10, 9, 10, 11 })[beat], ({ 1, -1, 1.5, 2 })[beat] },
  }
  for layer, scale in ipairs({ 1, 0.66, 0.36 }) do
    for _, one in ipairs(tongues) do
      local high = one[3] * scale
      for up = 0, math.floor(high) do
        local along = up / one[3]
        local reach, cx = one[2] * scale * (1 - up / (high + 0.6)) ^ 0.95, x + one[1] + (one[4] + p.sway * 0.6) * along ^ 1.4
        for col = math.floor(cx - reach + 0.5), math.floor(cx + reach + 0.5) do c:set(col, y + 2 - up, k[layer * 2 - 1]) end
      end
    end
  end
  c:rect(x - 6, y + 3, 13, 2, k[3]); c:rect(x - 5, y + 2, 11, 1, k[3])
end
function stamps.lightning(c, x, y, p, k)
  -- 정전기로 곤두선 옆머리. 45도로 곧게 뻗는다. 가운데 번개는 모자처럼 따로 얹는다.
  c:stamp(x - 12, y - 2, {
    "2......................1", "32....................21", "332..................211", ".3332..............2211.", "..3333............3221..", "...3333..........3322...",
  }, { ["1"] = k[1], ["2"] = k[2], ["3"] = k[3] })
end
function stamps.earth(c, x, y, p)
  -- 이끼 모자가 이마로 둥글게 세 번 흘러내린다. 밑에 그늘을 한 줄 깔아 도톰하게 보인다.
  local moss = {
    "......lllllll......", "...lkkkllllllgg....", ".lkkkllllllllllgg..", "lkkkllllllllllllggg.", "llklllllllllllllgggg", ".lllll.lllllll.ggggg", "..lll...lllll...ggg.",
  }
  c:stamp(x - 9, y + 1, moss, { l = "leaf", k = "leaf", g = "leaf" })
  c:stamp(x - 9, y, moss, { g = "clover", l = "lime", k = "leek" })
end
function stamps.chief() end

local hats = {}
function hats.lightning(c, x, y, p)
  local s = p.sway
  c:stamp(x - 4 + s, y - 10, { ".....yyy", "....yyy.", "...yyl..", "..yyll..", ".yyyyyl.", "....yyl.", "...yyl..", "...yl...", "..yl....", "..l.....", "..l....." }, { y = "lemon", l = "amber" })
end
function hats.earth(c, x, y, p)
  local s = p.sway
  c:rect(x, y - 3, 1, 4, "leaf"); c:set(x + (s > 0 and 1 or 0), y - 4, "leaf")
  c:stamp(x - 8 + s, y - 9, { ".4444...", "455443..", "3544443.", ".3334443", "....3333" }, { ["3"] = "leaf", ["4"] = "lime", ["5"] = "sprout" })
  c:stamp(x + 1 + s, y - 8, { "...444.", ".445443", "4454433", "444333.", "33....." }, { ["3"] = "leaf", ["4"] = "lime", ["5"] = "sprout" })
end
function hats.chief(c, x, y, p)
  -- 풀이 죽은 천 모자다. 테가 눈 윗부분을 덮도록 눌러 쓰고, 부푼 윗부분은 제 무게로 오른쪽으로
  -- 넘어가 처진다. 끝으로 갈수록 몸보다 늦게 흔들린다. y는 테가 덮는 마지막 줄이다.
  local puffs = { { -7.5, -12, 9.7, 0.4 }, { 2.5, -17, 11.7, 0.8 }, { 12.5, -14, 9.7, 1.2 }, { 17.5, -6, 7.7, 1.4 }, { 19.5, 2, 5.7, 1.6 } }
  local function each(draw)
    for _, one in ipairs(puffs) do draw(x + one[1] + p.sway * one[4], y + one[2] - p.sway * one[4] * 0.3, one[3]) end
  end
  each(function(px, py, r) c:ellipse(px, py, r, r * 0.9, "silver") end)
  each(function(px, py, r) c:ellipse(px - 0.7, py - 0.9, r - 0.8, r * 0.9 - 1, "mist") end)
  each(function(px, py, r) c:ellipse(px - 1.2, py - 1.4, r - 1.5, r * 0.9 - 1.8, "pearl") end)
  each(function(px, py, r) c:ellipse(px - 1.9, py - 2.1, r - 2.6, r * 0.9 - 3, "white") end)
  -- 테에서 부챗살처럼 퍼지다 처진 쪽으로 휘는 주름.
  local s = p.sway
  c:line(x - 9, y - 7, x - 11, y - 12, "mist"); c:line(x - 3, y - 7, x - 3 + s, y - 15, "mist")
  c:line(x + 3, y - 7, x + 6 + s, y - 15, "mist"); c:line(x + 9, y - 7, x + 14 + s, y - 10, "silver"); c:line(x + 14 + s, y - 10, x + 17 + s, y - 10, "silver")
  c:rect(x - 14, y - 6, 29, 4, "white"); c:rect(x + 9, y - 6, 6, 4, "mist"); c:rect(x + 12, y - 6, 3, 4, "silver")
  c:rect(x - 14, y - 3, 29, 4, "red"); c:rect(x - 14, y - 3, 23, 1, "coral"); c:rect(x + 9, y - 3, 6, 4, "wine")
  c:rect(x - 9, y + 1, 19, 1, "red")
  -- 테 앞으로 늘어진 끝자락.
  local tip = puffs[5]
  local tx, ty = x + tip[1] + s * tip[4], y + tip[2] - s * tip[4] * 0.3
  c:ellipse(tx, ty, tip[3], tip[3] * 0.9, "silver"); c:ellipse(tx - 0.7, ty - 0.9, tip[3] - 0.8, tip[3] * 0.9 - 1, "mist"); c:ellipse(tx - 1.2, ty - 1.4, tip[3] - 1.5, tip[3] * 0.9 - 1.8, "pearl"); c:ellipse(tx - 1.7, ty - 1.9, tip[3] - 2.3, tip[3] * 0.9 - 2.7, "white")
end

local function face(c, kind, k, cx, y, p)
  local side = p.dir == "side"
  if kind == "chief" then
    -- 모자가 눈 위쪽을 덮으므로 눈을 크게 그리고 눈빛과 눈웃음은 테 밑에 둔다.
    for at, x in ipairs({ cx - 8, cx + 5 }) do
      if p.eyes == "shut" then c:rect(x, y + 5, 4, 1, "ink")
      elseif p.eyes == "happy" then c:stamp(x - 1, y + 3, { ".iiii.", "ii..ii", "i....i" }, { i = "ink" })
      elseif p.eyes == "tired" then c:rect(x, y + 4, 4, 2, "ink"); c:rect(x - 1, y + 3, 6, 1, "ink")
      else c:rect(x, y, 4, 7, "ink"); c:rect(x, y + 3, 2, 2, "white") end
    end
    -- 말할 때 콧수염이 들썩이고 그 밑으로 입이 보인다. 가운데 골과 털 결, 말린 끝이 있어야 입이 아니라 수염으로 읽힌다.
    local up = p.mouth == "open" and 1 or 0
    if up == 1 then c:stamp(cx - 2, y + 14, { "iiiii", "iwrwi", ".iii." }, { i = "ink", w = "wine", r = "rose" }) end
    c:stamp(cx - 12, y + 8 - up, {
      ".ccc...................ccc.", "cc.cc.................cc.cc", "cc.....ccccc...ccccc.....cc", "cc...ccooooccccooooccc...cc",
      ".ccccoowwwoccccowwwooccccc.", "..cccwwcccwccccwcccwwcccc..", "...cccccccccc.cccccccccc...", ".....cccccc.....cccccc.....",
    }, { c = "cocoa", w = "wood", o = "oak" })
    return
  end
  local left, right = side and cx + 1 or cx - 7, side and cx + 9 or cx + 5
  -- 옆모습에서 먼 쪽 눈은 좁다.
  for at, x in ipairs({ left, right }) do
    local w = side and at == 2 and 2 or 3
    if p.eyes == "shut" then
      c:rect(x, y + 2, w, 1, "ink")
    elseif p.eyes == "happy" then
      c:set(x, y + 2, "ink"); c:rect(x + 1, y + 1, w - 2 > 0 and w - 2 or 1, 1, "ink"); c:set(x + w - 1, y + 2, "ink")
      if w == 3 then c:set(x - 1, y + 3, "ink"); c:set(x + 3, y + 3, "ink") end
    elseif p.eyes == "tired" then
      c:rect(x, y + 2, w, 2, "ink"); c:rect(x - 1, y + 1, w + 1, 1, "ink")
    else
      c:rect(x, y, w, 5, "ink")
      c:rect(x, y, w == 3 and 2 or 1, 2, "white")
      if kind == "earth" and p.eyes ~= "wide" then
        -- 반쯤 내려온 눈꺼풀.
        c:rect(x, y, w, 1, k[3]); c:rect(x, y + 1, w - 1, 1, "white")
      end
    end
    if kind == "fire" and p.eyes ~= "happy" then
      local low = p.eyes == "tired" and 1 or 0
      if at == 1 then c:line(x - 1, y - 3 + low, x + 2, y - 1 + low, "wine") else c:line(x + w, y - 3 + low, x, y - 1 + low, "wine") end
    end
  end
  -- 볼.
  c:rect(left - 2, y + 5, 3, 1, k.cheek)
  if not side then c:rect(right + 2, y + 5, 3, 1, k.cheek) end
  local mouth = side and cx + 6 or cx
  if side and (p.mouth == nil or p.mouth == "flat") then c:rect(mouth - 1, y + 6, 2, 1, "ink"); return end
  local my = y + 4
  if p.mouth == "open" then
    c:stamp(mouth - 2, my, { "iiiii", "iwwwi", ".rrr." }, { i = "ink", w = "wine", r = "rose" })
  elseif p.mouth == "flat" then
    c:rect(mouth - 1, my + 1, 3, 1, "ink")
  elseif p.mouth == "o" then
    c:rect(mouth - 1, my, 2, 2, "ink")
  elseif kind == "fire" then
    -- 송곳니를 드러낸 입.
    c:rect(mouth - 2, my + 1, 5, 1, "ink"); c:set(mouth + 1, my + 2, "white")
  else
    c:set(mouth - 2, my, "ink"); c:rect(mouth - 1, my + 1, 3, 1, "ink"); c:set(mouth + 2, my, "ink")
  end
end

-- p: dir, stretch(1 기준 높이), lean(위쪽이 기운 px), wave·bulge·phase(몸을 타고 오르는 물결),
--    tail(뒤로 끌리는 발), sway(머리 장식이 늦게 따라온 px), eyes, mouth, tick, sweat, spark
local function draw(kind, p)
  local c = lib.canvas(SIZE, SIZE)
  local k = kinds[kind]
  local size = kind == "chief" and 1.2 or 1
  local high = math.floor(HIGH * size * p.stretch + 0.5)
  local wide = WIDE * (size + 1) / 2 / p.stretch ^ 0.7
  local top = FOOT - high
  local left, right, middle, half = silhouette(p, high, wide)
  for row = 0, high - 1 do
    local dy = (row + 0.5) / high * 2 - 1
    for x = left[row], right[row] do
      local dx = (x - middle[row]) / (wide / 2)
      local function reach(ox, oy, rx, ry) return math.sqrt(((dx - ox) / rx) ^ 2 + ((dy - oy) / ry) ^ 2) end
      local rim, glow = reach(0, 0.2, 0.84, 0.94), reach(0.08, 0.66, 0.62, 0.46)
      c:set(x, top + row, k[row == high - 1 and 1 or glow < 1 and 5 or glow < 1.26 and 4 or rim < 0.9 and 3 or rim < 1.02 and 2 or 1])
    end
  end
  local peak = math.floor(middle[0] + 0.5)
  if kind == "water" then
    -- 몸속 공기 방울 둘이 번갈아 떠오른다.
    for _, spot in ipairs({ { -11, 0 }, { 8, 4 } }) do
      local rise = (p.tick + spot[2]) % 8
      if rise < 5 then c:rect(peak + spot[1], FOOT - 5 - rise, 2, 2, "foam") end
    end
  end
  if kind == "fire" then
    -- 속에서 타는 불씨.
    local r = 3 + (p.tick % 4 == 1 and 1 or 0)
    c:ellipse(middle[high - 1], FOOT - 1, r + 5, r, k.shine, function(_, y) return y < FOOT - 1 end)
  end
  stamps[kind](c, peak, top, p, k)
  -- 바닥 오른쪽 안쪽에 맺힌 빛.
  for row = high - 9, high - 4 do
    local bend = row > high - 6 and high - 6 - row or 0
    c:set(right[row] - 2 + bend, top + row, k.shine)
  end
  -- 유리처럼 또렷한 반사광. 큰 것 하나, 작은 점 하나.
  local shine = math.floor(high * 0.14)
  local gx = left[shine + 2] + 2
  local gy = top + shine + (kind == "earth" and 3 or 0)
  c:stamp(gx, gy, { ".sww", "swws", "wws.", "ws.." }, { w = "white", s = k.shine })
  c:rect(gx + 5, gy, 2, 1, "white")
  if kind == "chief" and p.dir ~= "up" then
    c:stamp(math.floor(middle[high - 3]) - 4, FOOT - 4, { "rr...rr", "rrrrrrr", "rr...rr" }, { r = "red" })
  end
  if p.dir ~= "up" then
    face(c, kind, k, math.floor(middle[math.floor(high * 0.5)]), top + math.floor(high * (kind == "chief" and 0.2 or 0.44)), p)
  end
  c:tidy(); c:outline(k.edge)
  if kind == "chief" then
    local big = lib.canvas(TALL, TALL)
    big:paste(c, (TALL - SIZE) / 2, TALL - SIZE)
    c, peak, top = big, peak + (TALL - SIZE) / 2, top + TALL - SIZE
  end
  if hats[kind] then
    local hat = lib.canvas(c.width, c.height)
    hats[kind](hat, peak, kind == "chief" and top + math.floor(high * 0.2) or top, p)
    hat:tidy(); hat:outline(kind == "chief" and "slate" or k.edge)
    c:paste(hat, 0, 0)
  end
  if p.sweat then c:stamp(33 + (c.width - SIZE) / 2, top + 1 + p.sweat, { ".s.", "sfs", "sfs", ".s." }, { s = "sky", f = "foam" }) end
  for _, at in ipairs(p.spark or {}) do
    c:stamp(at[1], at[2], { ".y.", "yyy", ".y." }, { y = "butter" })
  end
  c:tidy()
  return c
end

local function frames(kind, dir, list)
  local out = {}
  for at, p in ipairs(list) do
    p.dir, p.tick = dir, p.tick or at - 1
    for key, rest in pairs({ stretch = 1, lean = 0, sway = 0, wave = 0, bulge = 0, phase = 0, tail = 0 }) do p[key] = p[key] or rest end
    out[at] = draw(kind, p)
  end
  return out
end

-- 한 바퀴를 count장으로 나눠 부드럽게 오간다.
local function cycle(count, make)
  local out = {}
  for at = 0, count - 1 do out[at + 1] = make(math.sin(at / count * 2 * math.pi), math.sin((at - 1.3) / count * 2 * math.pi), at) end
  return out
end
local near = function(value) return math.floor(value + 0.5) end

local function clips(kind)
  local out = {}
  local function add(name, ms, make)
    for _, dir in ipairs({ "down", "side", "up" }) do
      out[#out + 1] = { name .. "-" .. dir, ms, frames(kind, dir, make(dir)) }
    end
  end
  -- 숨쉬기. 박자로 성격을 나눈다.
  local rest = ({ water = 170, fire = 140, lightning = 130, earth = 240, chief = 200 })[kind]
  local still = function(_, _, at)
    if kind ~= "lightning" then return end
    return ({ [2] = { { 3, 12 } }, [6] = { { 34, 17 } } })[at]
  end
  add("idle", rest, function()
    return cycle(8, function(now, late, at)
      return { stretch = 1 + 0.045 * now, bulge = 0.035, phase = at / 8 * 2 * math.pi, sway = near(late * 0.7), spark = still(now, late, at) }
    end)
  end)
  add("blink", 80, function() return { { eyes = "shut" }, { eyes = "shut" } } end)
  -- 바닥을 따라 밀려간다. 몸이 낮게 늘어나며 앞이 나가고, 끌리던 꼬리가 따라붙는다.
  add("walk", 80, function(dir)
    return cycle(6, function(now, late, at)
      local side = dir == "side"
      return {
        stretch = 0.93 + 0.07 * now, lean = side and 2 - near(now) or 0, tail = side and 2.5 - 2 * now or 0,
        wave = side and 0 or 1.4, bulge = 0.04, phase = at / 6 * 2 * math.pi, sway = side and -1 or -near(late), eyes = "wide",
      }
    end)
  end)
  -- 멈추면 남은 힘으로 두어 번 출렁이다 잦아든다.
  add("settle", 80, function(dir)
    local out = {}
    for at = 0, 6 do
      local left = (1 - at / 7) ^ 1.3
      out[at + 1] = {
        stretch = 1 - 0.13 * left * math.cos(at * 1.6), lean = dir == "side" and near(3 * left * math.cos(at * 1.6)) or 0,
        bulge = 0.06 * left, phase = at * 1.6, sway = near(-2 * left * math.cos(at * 1.6 - 0.9)),
      }
    end
    return out
  end)
  -- 말하기. 입만 움직이고 몸은 숨쉬는 폭을 넘지 않는다.
  out[#out + 1] = { "talk", 110, frames(kind, "down", {
      { mouth = "open" }, {}, { mouth = "o", stretch = 1.045 }, { mouth = "open", stretch = 1.045 }, {}, { mouth = "open" },
  }) }
  add("work", 80, function()
    return {
      { stretch = 1.05, lean = -1, eyes = "wide" }, { stretch = 1.1, lean = -2, sway = 1, eyes = "wide", mouth = "o" },
      { stretch = 0.95, lean = 1, sway = -1, eyes = "shut", mouth = "open" }, { stretch = 0.88, lean = 2, sway = -1, eyes = "shut", mouth = "open" },
      { stretch = 0.95, lean = 1, eyes = "shut" }, {},
    }
  end)
  add("pick", 80, function()
    return { { stretch = 0.93, eyes = "wide" }, { stretch = 1.05, eyes = "wide", mouth = "o" }, { stretch = 1.08, sway = -1, mouth = "open" }, { stretch = 1.03 }, {} }
  end)
  -- 행동력을 다 쓰면 축 늘어져 느리게 숨만 쉰다.
  add("tired", 300, function()
    return cycle(6, function(now, late, at)
      return { stretch = 0.8 + 0.03 * now, eyes = "tired", mouth = "flat", sway = near(late), sweat = at < 4 and at or nil }
    end)
  end)
  -- 기쁠 때도 뛰지 않는다. 눈웃음을 짓고 좌우로 흔든다.
  out[#out + 1] = { "happy", 110, frames(kind, "down", cycle(8, function(now, late, at)
    return { stretch = 1 + 0.045 * math.sin(at / 4 * 2 * math.pi), wave = 2.5, bulge = 0.05, phase = at / 8 * 2 * math.pi, sway = near(late), eyes = "happy", mouth = "open" }
  end)) }
  return out
end

for kind in pairs(kinds) do
  local all = clips(kind)
  -- 점장은 대사와 첫 화면에만 나와 앞모습만 있으면 된다.
  if kind == "chief" then
    local front = {}
    for _, clip in ipairs(all) do if not clip[1]:find("side") and not clip[1]:find("up") then front[#front + 1] = clip end end
    lib.save(app.params.dir .. "/chief.aseprite", front)
  else
    lib.save(app.params.dir .. "/slime-" .. kind .. ".aseprite", all)
  end
end
