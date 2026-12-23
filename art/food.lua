-- 재료와 음식. 26px 캔버스에 그리고, 저장할 때 짙은 바깥선 밖으로 흰 여백을 둘러 28px이 된다.
-- 그릇만 32px이고 여백이 없다.
--
-- 1. 익혀도 그 재료다. 버섯을 굽거나 튀기면 같은 윤곽에 색과 겉면만 바뀐다. 그래야 한눈에 이어진다.
--      버섯 → 튀긴 버섯, 구운 버섯 / 감자 → 구운 감자 / 채 썬 감자 → 감자튀김 / 채 썬 양배추 + 당근 → 샐러드
-- 2. 모양은 단순하게, 명암은 부드럽게. 무늬는 세 개를 넘기지 않고, 대신 색을 대여섯 단으로 둥글게 굴린다.
--    바깥선도 검정이 아니라 그 재료의 가장 짙은 색이다.
-- 3. 윤곽은 줄마다 왼쪽 끝과 오른쪽 끝을 적는다. 폭이 고르게 줄거나 늘어야(2,2,1,1…) 지글거리지 않는다.
-- 4. 이웃 없는 점은 찍지 않는다. 가장 작은 무늬가 두 칸이다. art/audit.lua가 3과 4를 잰다.
local lib = dofile(app.params.dir .. "/lib.lua")
local food = {}
local SIZE = 26

-- 줄마다 { 왼쪽 끝, 오른쪽 끝 }. 칸이 안에 드는지 묻는 함수를 돌려준다.
local function spans(top, rows)
  return function(x, y) local row = rows[y - top + 1]; return row ~= nil and x >= row[1] and x <= row[2] end
end
-- 살 한 덩어리를 둥글게 칠한다. 가장자리에서 떨어진 만큼 부풀었다고 보고, 왼쪽 위에서 오는 빛을 받는 만큼
-- ramp(짙은 쪽부터)에서 색을 고른다. 돌려주는 함수로 그 자리의 단을 올리거나 내려 무늬를 찍는다.
local function round(c, inside, ramp, puff)
  local w, h = c.width, c.height
  local high, most = {}, 0
  local function at(x, y) return high[y] and high[y][x] or 0 end
  for y = 0, h - 1 do high[y] = {}; for x = 0, w - 1 do
    local near = 0
    if inside(x, y) then
      near = 99
      for v = -1, h do for u = -1, w do
        if not inside(u, v) then near = math.min(near, math.sqrt((u - x) ^ 2 + (v - y) ^ 2)) end
      end end
    end
    high[y][x], most = near, math.max(most, near)
  end end
  most = math.min(most, puff or 9)
  for y = 0, h - 1 do for x = 0, w - 1 do
    high[y][x] = math.sqrt(math.max(0, 1 - (1 - math.min(high[y][x], most) / most) ^ 2)) * most
  end end
  for _ = 1, 3 do
    local soft = {}
    for y = 0, h - 1 do soft[y] = {}; for x = 0, w - 1 do
      local sum = 0
      for v = -1, 1 do for u = -1, 1 do sum = sum + at(x + u, y + v) end end
      soft[y][x] = sum / 9
    end end
    high = soft
  end
  local tone = {}
  for y = 0, h - 1 do tone[y] = {}; for x = 0, w - 1 do if inside(x, y) then
    local dx, dy = (at(x + 1, y) - at(x - 1, y)) / 2, (at(x, y + 1) - at(x, y - 1)) / 2
    local light = (dx * 0.52 + dy * 0.62 + 0.6) / math.sqrt(dx * dx + dy * dy + 1)
    -- 평평한 곳(0.6)이 ramp 한가운데에 온다. 제 색이 가장 넓고, 빛과 그늘은 가장자리에 좁게 앉는다.
    local level = light < 0.6 and 0.52 * (light + 0.25) / 0.85 or 0.52 + 0.48 * (light - 0.6) / 0.38
    tone[y][x] = math.max(1, math.min(#ramp, math.floor(level * #ramp) + 1))
  end end end
  for y = 0, h - 1 do for x = 0, w - 1 do if tone[y][x] then c:set(x, y, ramp[tone[y][x]]) end end end
  return function(step, list)
    for _, r in ipairs(list) do for y = r[2], r[2] + r[4] - 1 do for x = r[1], r[1] + r[3] - 1 do
      if tone[y] and tone[y][x] then c:set(x, y, ramp[math.max(1, math.min(#ramp, tone[y][x] + step))]) end
    end end end
  end
end
local function rects(c, color, list) for _, r in ipairs(list) do c:rect(r[1], r[2], r[3], r[4], color) end end

-- ---------- 감자
local POTATO = spans(5, {
  { 11, 18 }, { 8, 20 }, { 6, 21 }, { 5, 22 }, { 4, 22 }, { 3, 23 }, { 3, 23 }, { 2, 23 },
  { 2, 23 }, { 2, 22 }, { 2, 22 }, { 3, 21 }, { 3, 20 }, { 4, 19 }, { 5, 17 }, { 7, 14 },
})
function food.potato()
  local c = lib.canvas(SIZE, SIZE)
  local mark = round(c, POTATO, { "russet", "oak", "toast", "honey", "wheat", "sand", "vanilla" })
  mark(-2, { { 16, 10, 2, 1 }, { 9, 14, 2, 1 }, { 15, 16, 2, 1 } })
  return c, "cocoa"
end
-- 통감자구이: 같은 감자가 갈색으로 익고, 위에 얹은 버터가 녹아 흐른다.
food["roasted-potato"] = function()
  local c = lib.canvas(SIZE, SIZE)
  round(c, POTATO, { "cocoa", "wood", "russet", "oak", "toast", "honey" })
  c:stamp(8, 6, {
    "..bbbbbb..",
    "bbbyyyyygg",
    "byyyyyyyga",
    "yyyyyyygga",
    "ggyyygggaa",
    "..yyga....",
    "..ygga....",
    "...aa.....",
  }, { b = "butter", y = "lemon", g = "gold", a = "amber" })
  return c, "bark"
end

-- ---------- 버섯
local CAP = spans(2, {
  { 9, 16 }, { 7, 18 }, { 5, 20 }, { 4, 21 }, { 3, 22 }, { 3, 22 }, { 2, 23 }, { 2, 23 }, { 2, 23 }, { 2, 23 }, { 3, 22 },
})
local STEM = spans(14, { { 9, 16 }, { 9, 16 }, { 9, 16 }, { 9, 16 }, { 9, 16 }, { 8, 17 }, { 8, 17 }, { 8, 17 }, { 9, 16 } })
-- under는 갓 밑 그늘. 짙은 색에서 옅은 색으로 두 줄.
local function mushroom(cap, stem, under)
  local c = lib.canvas(SIZE, SIZE)
  local foot = round(c, STEM, stem)
  c:rect(5, 13, 16, 1, under[1]); c:rect(9, 14, 8, 1, under[1]); c:rect(9, 15, 8, 1, under[2])
  return c, round(c, CAP, cap), foot
end
function food.mushroom()
  local c = mushroom({ "toast", "honey", "wheat", "sand", "vanilla", "cream" }, { "wheat", "sand", "vanilla", "cream", "white" }, { "russet", "wheat" })
  return c, "cocoa"
end
-- 버섯튀김: 같은 버섯이 노란 튀김옷을 입었다.
food["fried-mushroom"] = function()
  local c, cap, foot = mushroom({ "rust", "ember", "glaze", "amber", "gold", "lemon", "butter" }, { "rust", "ember", "glaze", "amber", "gold", "lemon" }, { "russet", "rust" })
  cap(2, { { 14, 5, 3, 2 }, { 10, 9, 3, 2 }, { 18, 9, 2, 2 } }); cap(-2, { { 14, 7, 3, 1 }, { 10, 11, 3, 1 }, { 18, 11, 2, 1 }, { 6, 10, 2, 1 } })
  foot(2, { { 10, 17, 2, 2 }, { 13, 19, 2, 2 } }); foot(-2, { { 10, 19, 2, 1 }, { 13, 21, 2, 1 } })
  return c, "cocoa"
end
-- 버섯구이: 같은 버섯에 석쇠 자국 세 줄이 남았다.
food["grilled-mushroom"] = function()
  local c, cap = mushroom({ "wood", "russet", "oak", "toast", "honey", "wheat" }, { "oak", "toast", "honey", "wheat", "sand" }, { "cocoa", "oak" })
  for _, x in ipairs({ 6, 11, 16 }) do for step = 0, 5 do c:rect(x + step, 11 - step, 2, 1, "cocoa") end end
  return c, "bark"
end

-- ---------- 채 썬 것. 토막은 45도로만 눕힌다. 칸마다 계단이 하나씩이라 떨리지 않는다.
-- ramp는 짙은 쪽부터 네 단. 잘린 끝은 한 단 밝다.
local function sticks(ramp, gap)
  local c = lib.canvas(SIZE, SIZE)
  local turn = { 1, 1, 2, 3, 3, 4, 4 }
  for y = 0, SIZE - 1 do for x = 0, SIZE - 1 do
    local along, across = x + y, x - y
    for _, s in ipairs({ { 17, 36, 6 }, { 13, 38, -3 }, { 14, 33, -12 } }) do
      local d = across - s[3]
      if along >= s[1] and along <= s[2] and d >= 0 and d <= 6 then
        c:set(x, y, ramp[math.min(5, turn[d + 1] + (along <= s[1] + 3 and 1 or 0))])
      end
    end
    -- 토막 사이의 틈
    if not c:filled(x, y) and along >= 15 and along <= 35 and (across == 4 or across == 5 or across == -4 or across == -5) then c:set(x, y, gap) end
  end end
  return c, gap
end
food["shredded-potato"] = function() return sticks({ "wheat", "sand", "vanilla", "cream", "white" }, "wood") end
food["shredded-carrot"] = function() return sticks({ "rust", "ember", "glaze", "amber", "gold" }, "wine") end
-- 감자튀김: 같은 감자채가 노릇해졌다.
food["fried-potato"] = function() return sticks({ "glaze", "amber", "gold", "lemon", "butter" }, "wood") end

-- 양배추채: 가늘고 휜 가닥이 두 갈래로 감긴 더미. 샐러드는 같은 더미에 당근 가닥이 섞인다.
local HEAP = spans(6, {
  { 9, 16 }, { 7, 18 }, { 6, 19 }, { 5, 20 }, { 4, 21 }, { 4, 21 }, { 3, 22 }, { 3, 22 }, { 3, 22 }, { 2, 23 }, { 2, 23 },
  { 2, 23 }, { 2, 23 }, { 2, 23 }, { 3, 22 }, { 4, 21 }, { 6, 19 },
})
local GREEN, ORANGE = { "leaf", "grass", "lime", "leek", "sprout", "celery", "butter" }, { "red", "rust", "ember", "glaze", "amber", "gold", "lemon" }
local function nest(wide, back, front, reach, skip, orange)
  local c = lib.canvas(SIZE, SIZE)
  for y = 0, SIZE - 1 do for x = 0, SIZE - 1 do if HEAP(x, y) then
    local far, near = math.sqrt((x - back) ^ 2 + (y - 25) ^ 2) + skip, math.sqrt((x - front) ^ 2 + (y - 25) ^ 2) + 2
    local at = math.floor(near - 2 < reach and near or far)
    local tones = orange and at // wide % 3 == 2 and ORANGE or GREEN
    -- 가닥마다 아래가 짙고 위가 밝다. 더미 전체도 오른쪽 아래로 갈수록 한 단씩 가라앉는다.
    local turn = at % wide * 3 // (wide - 1)
    local sink = (x + 1.6 * y) / 44
    c:set(x, y, tones[math.max(1, math.min(7, 3 + turn - (sink > 1.02 and 1 or 0) + (sink < 0.62 and 1 or 0)))])
  end end end
  return c, orange and "pine" or "moss"
end
food["shredded-cabbage"] = function() return nest(4, 17, 4, 10.5, 0) end
function food.salad() return nest(4, 17, 4, 10.5, 0, true) end

-- ---------- 당근
function food.carrot()
  local c = lib.canvas(SIZE, SIZE)
  c:stamp(5, 1, {
    "......lkdd......",
    ".lll..lkgd..lgg.",
    ".lkkl.lkgd.lkgd.",
    "..lkkglkgdglgd..",
    "..dglglkgdlggd..",
    "...dgglkgdggd...",
    ".....dggggd.....",
  }, { d = "leaf", g = "grass", l = "lime", k = "leek" })
  local mark = round(c, spans(7, {
    { 9, 16 }, { 7, 18 }, { 6, 19 }, { 6, 19 }, { 6, 19 }, { 7, 18 }, { 7, 18 }, { 7, 18 }, { 8, 17 }, { 8, 17 },
    { 8, 17 }, { 9, 16 }, { 9, 16 }, { 9, 16 }, { 10, 15 }, { 10, 15 }, { 11, 14 }, { 12, 13 },
  }), { "red", "rust", "ember", "glaze", "amber", "gold" })
  mark(-1, { { 14, 11, 5, 1 }, { 7, 14, 4, 1 }, { 13, 17, 4, 1 } })
  return c, "wine"
end

-- ---------- 양배추
function food.cabbage()
  local c = lib.canvas(SIZE, SIZE)
  local ball = spans(2, {
    { 9, 16 }, { 7, 18 }, { 5, 20 }, { 4, 21 }, { 3, 22 }, { 3, 22 }, { 2, 23 }, { 2, 23 }, { 2, 23 }, { 2, 23 }, { 2, 23 }, { 2, 23 },
    { 2, 23 }, { 2, 23 }, { 3, 22 }, { 3, 22 }, { 4, 21 }, { 5, 20 }, { 7, 18 }, { 9, 16 },
  })
  round(c, ball, { "grass", "lime", "leek", "sprout", "celery", "butter" })
  -- 둥근 겉잎 두 장이 앞에서 겹친다. 얇은 가장자리에서 속으로 갈수록 짙어진다.
  for _, leaf in ipairs({ { 23, 20, 11 }, { 3, 21, 13 } }) do
    local function far(x, y) return math.sqrt((x - leaf[1]) ^ 2 + (y - leaf[2]) ^ 2) - leaf[3] end
    for y = 0, SIZE - 1 do for x = 0, SIZE - 1 do if ball(x, y) and far(x, y) > 0 and far(x, y) <= 1 then c:set(x, y, "grass") end end end
    round(c, function(x, y) return ball(x, y) and far(x, y) <= 0 end, { "leaf", "grass", "grass", "lime", "leek", "leek" })
    for y = 0, SIZE - 1 do for x = 0, SIZE - 1 do
      local d = far(x, y)
      if ball(x, y) and d <= 0 and d > -2.4 then c:set(x, y, d > -1.3 and "cream" or "celery") end
    end end
  end
  return c, "moss"
end

-- ---------- 딸기
function food.strawberry()
  local c = lib.canvas(SIZE, SIZE)
  round(c, spans(6, {
    { 4, 21 }, { 3, 22 }, { 3, 22 }, { 2, 23 }, { 2, 23 }, { 2, 23 }, { 2, 23 }, { 3, 22 }, { 3, 22 }, { 4, 21 }, { 4, 21 },
    { 5, 20 }, { 6, 19 }, { 7, 18 }, { 8, 17 }, { 10, 15 },
  }), { "wine", "berry", "red", "scarlet", "coral", "salmon" })
  c:stamp(4, 1, {
    "........lg........",
    "........lg........",
    "...llllkkllggg....",
    ".lllkkkkklllgggg..",
    "llkkkklllkkllllggg",
    "ggllllggglllggggdd",
    ".gggg..gggg..gddd.",
    "..gg....gg....dd..",
  }, { d = "leaf", g = "grass", l = "lime", k = "leek" })
  rects(c, "butter", { { 8, 11, 1, 2 }, { 12, 13, 1, 2 }, { 7, 15, 1, 2 } })
  rects(c, "gold", { { 17, 11, 1, 2 }, { 17, 15, 1, 2 }, { 12, 18, 1, 2 } })
  return c, "bark"
end

-- ---------- 바나나
function food.banana()
  local c = lib.canvas(SIZE, SIZE)
  local left = spans(3, {
    { 4, 6 }, { 4, 7 }, { 3, 7 }, { 3, 8 }, { 3, 8 }, { 3, 9 }, { 3, 9 }, { 3, 10 }, { 4, 11 }, { 4, 13 },
    { 5, 23 }, { 5, 22 }, { 6, 21 }, { 7, 20 }, { 8, 18 }, { 10, 16 },
  })
  local tip = spans(11, { { 21, 23 }, { 18, 23 } })
  round(c, function(x, y) return left(x, y) or tip(x, y) end, { "ember", "glaze", "amber", "gold", "lemon", "lemon", "butter" })
  rects(c, "leaf", { { 5, 1, 2, 3 } }); rects(c, "lime", { { 4, 1, 1, 3 }, { 4, 4, 2, 1 } }); rects(c, "grass", { { 6, 4, 1, 1 } })
  rects(c, "wood", { { 22, 11, 2, 2 } })
  return c, "cocoa"
end

-- ---------- 스무디. 잔에 과일 색을 가득 채우고, 무슨 과일인지는 잔에 걸쳐 둔다.
-- drink는 짙은 쪽부터 다섯 단, straw는 두 단.
local function smoothie(drink, straw, slice)
  local c = lib.canvas(SIZE, SIZE)
  for y = 1, 8 do
    local color = (y - 1) // 2 % 2 == 0
    c:rect(7, y, 3, 1, color and straw[1] or "white"); c:set(9, y, color and straw[2] or "mist")
  end
  local glass = {}
  for y = 7, 24 do local inset = (y - 7) // 6; glass[#glass + 1] = { 3 + inset, 19 - inset } end
  local inside = spans(7, glass)
  for y = 7, 24 do for x = 0, 25 do if inside(x, y) then
    local row = glass[y - 6]
    local across = (x - row[1]) / (row[2] - row[1])
    if y >= 11 and y <= 22 and x > row[1] and x < row[2] then
      -- 둥근 기둥: 왼쪽이 밝고 오른쪽으로 갈수록 짙다. 맨 오른쪽은 유리에 되비친 빛.
      local turn = across < 0.16 and 4 or across < 0.34 and 5 or across < 0.58 and 4 or across < 0.76 and 3 or across < 0.9 and 2 or 3
      if y >= 21 then turn = math.max(1, turn - 1) end
      c:set(x, y, drink[turn])
    else
      c:set(x, y, (y == 7 or across < 0.2 and y < 23) and "white" or across > 0.8 and "aqua" or "foam")
    end
  end end end
  -- 거품이 뜬 윗면.
  c:rect(5, 10, 13, 1, drink[5]); c:rect(4, 11, 2, 1, drink[5])
  local fruit = lib.canvas(12, 12)
  local edge = slice(fruit)
  fruit:outline(edge)
  c:paste(fruit, 13, 1)
  -- 잔 밖으로 나온 바깥선은 저장할 때 다시 두른다.
  for y = 0, 12 do for x = 13, 25 do
    if c:is(x, y, edge) and not (inside(x - 1, y) or inside(x, y + 1)) then c:set(x, y) end
  end end
  return c, edge
end
food["strawberry-smoothie"] = function()
  return smoothie({ "rose", "petal", "blush", "blush", "milk" }, { "scarlet", "red" }, function(c)
    c:stamp(1, 1, {
      "..kkllgg..",
      "kkllllgggd",
      "cssrrrrrbb",
      "cssrrrrrbb",
      "ccsrrrrbbb",
      ".ssrrrrbb.",
      ".ssrrrbbb.",
      "..srrbbb..",
      "...rbbb...",
    }, { k = "leek", l = "lime", g = "grass", d = "leaf", c = "coral", s = "scarlet", r = "red", b = "berry" })
    return "bark"
  end)
end
food["banana-smoothie"] = function()
  return smoothie({ "amber", "gold", "lemon", "lemon", "butter" }, { "sky", "azure" }, function(c)
    c:stamp(1, 1, {
      "...ssss...",
      ".sswwwvvs.",
      ".swwwwvvs.",
      "swwwwwvvvh",
      "swwwoovvvh",
      "swwwoovvvh",
      "svwwvvvvhh",
      ".svvvvvvh.",
      ".ssvvvvhh.",
      "...shhh...",
    }, { s = "sand", h = "wheat", w = "cream", v = "vanilla", o = "toast" })
    return "cocoa"
  end)
end

-- ---------- 접시
local function disc(top, inset, list)
  local rows = {}
  for n, one in ipairs(list) do rows[n] = { inset + one, 31 - inset - one } end
  return spans(top, rows)
end
function food.plate(dirty)
  local c = lib.canvas(32, 24)
  local function fill(inside, color) for y = 0, 23 do for x = 0, 31 do if inside(x, y) then c:set(x, y, color) end end end end
  local rim, well = { 9, 6, 4, 3, 2, 1, 1, 1, 1, 2, 3, 4, 6, 9 }, { 6, 4, 2, 1, 1, 1, 1, 2, 4, 6 }
  fill(disc(9, 0, rim), "silver"); fill(disc(8, 0, rim), "mist"); fill(disc(7, 0, rim), "pearl")
  -- 테두리는 왼쪽 위가 희고, 우묵한 안쪽은 거꾸로 왼쪽 위가 그늘진다.
  local ring, bowl = disc(7, 0, rim), disc(9, 5, well)
  fill(function(x, y) return ring(x, y) and ring(x + 3, y + 3) end, "white")
  fill(bowl, "mist"); fill(function(x, y) return bowl(x, y) and bowl(x - 1, y - 1) end, "foam")
  fill(function(x, y) return bowl(x - 4, y - 2) and bowl(x + 3, y + 2) end, "white")
  if dirty then
    c:stamp(9, 10, {
      "..tttttt....",
      ".tthhhhtt...",
      "tthhhhhhtt..",
      ".tthhhhttttt",
      "...ttttt.ttt",
      ".....oooo...",
    }, { h = "wheat", t = "honey", o = "toast" })
  end
  return c, "slate"
end
food["dirty-plate"] = function() return food.plate(true) end

if not app.params.library then
  for name, make in pairs(food) do
    local item, edge = make()
    item:tidy(); item:outline(edge)
    local plate = item.width == 32
    local c = lib.canvas(item.width + (plate and 0 or 2), item.height + (plate and 0 or 2))
    c:paste(item, plate and 0 or 1, plate and 0 or 1)
    if not plate then
      -- 대각선에서도 끊기지 않게 여덟 방향으로 두른다.
      for y = 0, c.height - 1 do for x = 0, c.width - 1 do
        local near = false
        for dy = -1, 1 do for dx = -1, 1 do near = near or item:filled(x - 1 + dx, y - 1 + dy) end end
        if near and not c:filled(x, y) then c:set(x, y, "white") end
      end end
    end
    lib.save(app.params.dir .. "/food-" .. name .. ".aseprite", { { "still", 1000, { c } } })
  end
end
return food
