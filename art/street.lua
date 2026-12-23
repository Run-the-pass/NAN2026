-- 고르는 화면. 저녁 골목에 가게가 늘어서 있다. 열린 가게는 불이 켜져 있고,
-- 아직 못 가는 곳은 셔터가 내려와 사슬과 큰 자물쇠가 걸려 있다. 크기는 StageSelect.tsx와 맞춘다.
local dir = app.params.dir
local lib = dofile(dir .. "/lib.lua")
local function save(name, c) lib.save(dir .. "/" .. name .. ".aseprite", { { "still", 1000, { c } } }) end

-- 하늘과 불빛은 점으로 섞지 않는다. 가까운 색을 띠로 이어야 화면을 키워도 지글거리지 않는다.
-- bands = { { 시작, 색 }, ... }에서 at이 든 띠의 색.
local function band(bands, at)
  local n = 1
  while bands[n + 1] and at >= bands[n + 1][1] do n = n + 1 end
  return bands[n][2]
end

-- ---------- 첫 화면 배경 480×270. 영업을 앞둔 해 질 녘 주방이다.
-- 가운데는 간판과 단추, 가마솥이 가리므로 볼거리는 양옆에 둔다.
do
  local W, H, FLOOR = 480, 270, 194
  local c = lib.canvas(W, H)
  -- 회벽
  c:rect(0, 0, W, FLOOR, "plaster")
  for n = 0, 60 do c:rect(n * 71 % (W - 8), 24 + n * 37 % 130, n % 3 == 0 and 9 or 5, 1, "plaster2") end
  -- 드러난 벽돌
  for _, one in ipairs({ { 4, 118, 3 }, { 438, 112, 4 }}) do
    for row = 0, one[3] do for n = 0, 3 - (row + one[1]) % 2 do
      local x, y = one[1] + n * 10 + row % 2 * 5 - (row == one[3] and 4 or 0), one[2] + row * 6
      c:rect(x, y, 9, 5, "wood"); c:rect(x, y, 9, 1, "oak"); c:rect(x, y + 4, 9, 1, "cocoa")
    end end
  end
  -- 허리 높이 판벽
  c:rect(0, 146, W, FLOOR - 146, "wood"); c:rect(0, 144, W, 4, "oak"); c:rect(0, 144, W, 1, "honey"); c:rect(0, 148, W, 1, "bark")
  for x = 0, W - 1, 24 do
    c:box(x + 3, 153, 18, 32, "cocoa"); c:box(x + 4, 154, 16, 31, "wood"); c:rect(x + 5, 154, 14, 1, "bark"); c:rect(x + 4, 184, 16, 1, "oak")
  end
  c:rect(0, 188, W, 6, "cocoa"); c:rect(0, 188, W, 1, "oak"); c:rect(0, 193, W, 1, "ink")

  -- 창. 노을 진 언덕이 보인다.
  local function window(x)
    local y, wide, tall = 34, 84, 86
    c:box(x - 5, y - 5, wide + 10, tall + 9, "ink"); c:box(x - 4, y - 4, wide + 8, tall + 7, "oak"); c:rect(x - 3, y - 4, wide + 6, 1, "honey"); c:rect(x - 1, y - 1, wide + 2, tall + 2, "bark")
    local sky = { { 0, "violet" }, { 7, "orchid" }, { 14, "rose" }, { 21, "coral" }, { 28, "flame" }, { 35, "ember" }, { 42, "glaze" }, { 49, "amber" }, { 56, "gold" }, { 64, "lemon" } }
    for row = 0, tall - 1 do c:rect(x, y + row, wide, 1, band(sky, row)) end
    local function inside(px, py) return px >= x and px < x + wide and py >= y and py < y + tall end
    c:ellipse(x + 56, y + 58, 11, 11, "butter", inside); c:ellipse(x + 55, y + 57, 8, 8, "white", inside)
    c:ellipse(x + 20, y + 26, 11, 3, "blush", inside); c:ellipse(x + 28, y + 23, 8, 3, "blush", inside); c:rect(x + 9, y + 28, 30, 1, "sand")
    c:ellipse(x + 70, y + 92, 34, 24, "moss", inside); c:ellipse(x + 14, y + 94, 38, 26, "leaf", inside); c:ellipse(x + 12, y + 93, 34, 22, "grass", inside); c:ellipse(x + 48, y + 98, 30, 16, "pine", inside)
    -- 언덕 위 작은 집
    c:rect(x + 17, y + 63, 9, 8, "cream"); c:rect(x + 24, y + 63, 2, 8, "sand"); for n = 0, 4 do c:rect(x + 15 + n, y + 62 - n, 13 - n * 2, 1, "red") end; c:rect(x + 20, y + 66, 2, 2, "ember")
    c:rect(x + wide // 2 - 1, y, 3, tall, "oak"); c:rect(x + wide // 2 - 1, y, 1, tall, "honey"); c:rect(x, y + 40, wide, 3, "oak"); c:rect(x, y + 40, wide, 1, "honey")
    -- 커튼은 끈으로 묶었다.
    for side = 0, 1 do for row = 0, tall - 1 do
      local reach = row < 52 and math.floor(24 - row * 0.34) or math.floor(6 + (row - 52) * 0.3)
      for n = 0, reach - 1 do
        local fold = (n + (row > 52 and 1 or 0)) % 5
        c:set(side == 0 and x + n or x + wide - 1 - n, y + row, n == reach - 1 and "wine" or fold == 0 and "blush" or fold < 3 and "coral" or "red")
      end
    end
      c:rect(side == 0 and x or x + wide - 8, y + 50, 8, 4, "lemon"); c:rect(side == 0 and x or x + wide - 8, y + 53, 8, 1, "amber")
    end
    c:rect(x - 9, y - 9, wide + 18, 4, "ink"); c:rect(x - 8, y - 8, wide + 16, 2, "honey")
    for _, px in ipairs({ x - 10, x + wide + 7 }) do c:box(px, y - 10, 4, 6, "amber") end
    -- 창턱의 화분
    c:rect(x - 10, y + tall + 3, wide + 20, 7, "ink"); c:rect(x - 9, y + tall + 4, wide + 18, 5, "honey"); c:rect(x - 9, y + tall + 4, wide + 18, 1, "sand"); c:rect(x - 9, y + tall + 8, wide + 18, 1, "wood")
    for _, one in ipairs({ { 10, "rose" }, { 62, "lemon" } }) do
      local pot = lib.canvas(W, H); local px, py = x + one[1], y + tall - 7
      pot:rect(px, py, 13, 3, "coral"); pot:rect(px + 1, py + 3, 11, 7, "coral"); pot:rect(px + 9, py + 3, 3, 7, "red"); pot:rect(px, py, 13, 1, "blush")
      pot:ellipse(px + 6, py - 4, 7, 4.6, "leaf"); pot:ellipse(px + 5, py - 5, 5, 3, "grass")
      for _, d in ipairs({ { 1, -6 }, { 6, -9 }, { 10, -5 } }) do pot:rect(px + d[1], py + d[2], 3, 3, one[2]); pot:set(px + d[1] + 1, py + d[2] + 1, "white") end
      pot:outline(); c:paste(pot, 0, 0)
    end
  end
  window(44); window(352)

  -- 벽난로. 가마솥 뒤에서 불이 어른거린다.
  do
    c:rect(181, 12, 118, FLOOR - 12, "ink"); c:rect(182, 12, 116, FLOOR - 12, "steel")
    for row = 0, 25 do for n = -1, 5 do
      local x, y = 182 + n * 21 + row % 2 * 10, 12 + row * 7
      local from, to = math.max(182, x), math.min(298, x + 20)
      if to > from then local face = (n * 5 + row * 3) % 7; c:rect(from, y, to - from, 6, face == 0 and "silver" or face == 3 and "slate" or "steel"); c:rect(from, y, to - from, 1, "silver"); c:rect(from, y + 5, to - from, 2, "slate") end
    end end
    c:rect(176, 124, 128, 10, "ink"); c:rect(177, 125, 126, 8, "honey"); c:rect(177, 125, 126, 2, "sand"); c:rect(177, 131, 126, 2, "wood")
    for y = 142, FLOOR - 1 do
      local reach = y < 164 and math.floor(40 * math.sqrt(1 - ((164 - y) / 22) ^ 2) + 0.5) or 40
      c:rect(240 - reach - 3, y, reach * 2 + 6, 1, "ink"); c:rect(240 - reach, y, reach * 2, 1, "bark")
    end
    for y = 144, FLOOR - 1 do for x = 202, 277 do
      local d = math.sqrt(((x - 240) / 40) ^ 2 + ((y - 200) / 52) ^ 2)
      if y > 164 or math.abs(x - 240) < 40 * math.sqrt(1 - ((164 - y) / 22) ^ 2) - 1 then
        c:set(x, y, band({ { 0, "lemon" }, { 0.26, "gold" }, { 0.4, "amber" }, { 0.53, "glaze" }, { 0.65, "ember" }, { 0.76, "rust" }, { 0.86, "russet" }, { 0.95, "cocoa" }, { 1.04, "bark" } }, d))
      end
    end end
  end

  -- 바닥. 앞으로 올수록 넓어지는 널.
  local y = FLOOR
  for row, tall in ipairs({ 9, 11, 13, 14, 15, 16 }) do
    c:rect(0, y, W, tall, row % 2 == 0 and "floor1" or "floor2"); c:rect(0, y + tall - 1, W, 1, "floor3")
    for x = row * 31 % 60, W - 1, 48 + row * 5 do
      c:rect(x, y, 1, tall - 1, "floor3"); c:rect(x + 3, y + tall // 2, 9, 1, row % 2 == 0 and "floor2" or "floor3"); c:set(x + 2, y + 2, "bark"); c:set(x - 2, y + 2, "bark")
    end
    y = y + tall
  end
  -- 양탄자. 가마솥이 놓이는 자리다.
  for _, one in ipairs({ { 132, 28, "ink" }, { 131, 27, "bark" }, { 125, 24, "amber" }, { 123, 23, "wine" }, { 104, 17, "bark" }, { 102, 16, "wine" } }) do c:ellipse(239.5, 238, one[1], one[2], one[3]) end
  for n = 0, 35 do local a = n * math.pi / 18; c:rect(math.floor(240 + math.cos(a) * 113), math.floor(238 + math.sin(a) * 20), 3, 1, "honey") end

  -- 천장 들보와 매단 것들
  c:rect(0, 0, W, 16, "cocoa"); c:rect(0, 0, W, 3, "wood"); c:rect(0, 13, W, 3, "bark"); c:rect(0, 16, W, 1, "ink")
  for n = 0, 22 do c:rect(n * 43 % (W - 14), 5 + n * 3 % 7, 12, 1, "bark") end
  for _, x in ipairs({ 14, 150, 318, 454 }) do
    c:rect(x - 1, 0, 14, FLOOR, "ink"); c:rect(x, 0, 12, FLOOR, "wood"); c:rect(x, 0, 2, FLOOR, "oak"); c:rect(x + 9, 0, 3, FLOOR, "cocoa")
    for n = 0, 6 do c:rect(x + 4, 20 + n * 25 + x % 7, 1, 9, "cocoa") end
    c:rect(x - 3, 13, 18, 5, "ink"); c:rect(x - 2, 14, 16, 3, "honey"); c:rect(x - 3, FLOOR - 8, 18, 8, "ink"); c:rect(x - 2, FLOOR - 7, 16, 6, "oak"); c:rect(x - 2, FLOOR - 7, 16, 1, "honey")
  end
  local hung = lib.canvas(W, H)
  local function pan(x, from, r)
    hung:rect(x, 17, 1, from - 17, "steel"); hung:rect(x - 1, from, 3, 12, "wood"); hung:rect(x - 1, from, 1, 12, "oak")
    hung:ellipse(x + 0.5, from + 11 + r, r, r, "wood"); hung:ellipse(x + 0.5, from + 11 + r, r - 1, r - 1, "ember"); hung:ellipse(x - 0.5, from + 10 + r, r - 3, r - 3, "honey"); hung:line(x - r + 4, from + 9 + r, x - 2, from + 13, "butter")
  end
  pan(174, 22, 9); pan(306, 22, 9)
  -- 마늘과 고추
  for _, x in ipairs({ 32, 442 }) do
    hung:rect(x, 17, 1, 34, "sand")
    for n = 0, 3 do hung:ellipse(x - 2.5 + n % 2 * 5, 24 + n * 8, 4, 4, "cream"); hung:ellipse(x - 3 + n % 2 * 5, 23 + n * 8, 2, 2, "white"); hung:rect(x - 3 + n % 2 * 5, 19 + n * 8, 1, 2, "sand") end
  end
  for _, x in ipairs({ 6, 470 }) do
    hung:rect(x, 17, 1, 26, "leaf")
    for n = 0, 5 do local s = n % 2 == 0 and -1 or 1; hung:line(x + s * 2, 22 + n * 5, x + s * 4, 28 + n * 5, n % 3 == 1 and "ember" or "red", 2); hung:set(x + s * 2, 21 + n * 5, "grass") end
  end
  hung:outline(); c:paste(hung, 0, 0)

  -- 양 구석의 술통과 자루, 채소 바구니
  local goods = lib.canvas(W, H)
  local function barrel(x, base)
    for n = 0, 45 do
      local reach = 15 + math.floor(4 * math.sin(n / 45 * math.pi) + 0.5)
      goods:rect(x - reach, base - n, reach * 2, 1, "oak"); goods:rect(x - reach, base - n, 5, 1, "honey"); goods:rect(x + reach - 7, base - n, 7, 1, "wood")
      if n % 45 > 4 and n < 41 then goods:set(x - 6, base - n, "wood"); goods:set(x + 3, base - n, "wood") end
      if (n > 6 and n < 11) or (n > 34 and n < 39) then goods:rect(x - reach, base - n, reach * 2, 1, "steel"); goods:rect(x - reach + 2, base - n, 6, 1, "silver"); goods:rect(x + reach - 6, base - n, 6, 1, "slate") end
    end
    goods:ellipse(x - 0.5, base - 45, 15, 3.4, "wood"); goods:ellipse(x - 0.5, base - 45, 12.6, 2.2, "honey")
  end
  local function sack(x, base, heap, light)
    for n, p in ipairs({ { -9, -30 }, { 0, -33 }, { 9, -30 }, { -4, -28 }, { 5, -28 } }) do goods:ellipse(x + p[1], base + p[2], 6.4, 5.6, heap); goods:ellipse(x + p[1] - 1, base + p[2] - 1, 3.4, 2.6, light) end
    for n = 0, 26 do local reach = n < 4 and 16 + n or n > 22 and 15 or 19 - (n - 4) // 6; goods:rect(x - reach, base - n, reach * 2, 1, "sand"); goods:rect(x - reach, base - n, 3, 1, "cream"); goods:rect(x + reach - 5, base - n, 5, 1, "honey") end
    goods:rect(x - 17, base - 28, 34, 4, "cream"); goods:rect(x - 17, base - 25, 34, 1, "honey"); goods:rect(x - 6, base - 16, 12, 8, "honey"); goods:rect(x - 4, base - 14, 8, 1, "wood"); goods:rect(x - 4, base - 11, 6, 1, "wood")
  end
  barrel(30, 224); barrel(66, 216); sack(24, 252, "oak", "honey"); sack(72, 246, "red", "coral")
  barrel(450, 224); barrel(414, 216); sack(456, 252, "grass", "lime"); sack(408, 246, "ember", "amber")
  goods:outline(); c:paste(goods, 0, 0)
  save("home-bg", c)
end

-- ---------- 저녁 골목 480×270. 화면에서 가게와 픽셀 크기가 비슷해지는 크기다.
-- 멀리서부터 하늘, 구름, 먼 지붕, 가까운 집, 전구 줄, 길 순서로 겹친다. 가게 위로 보이는 지붕에 공을 들인다.
do
  local W, H, GROUND = 480, 270, 206
  local c = lib.canvas(W, H)
  local sky = { { 0, "navy" }, { 22, "dusk" }, { 48, "plum" }, { 78, "grape" }, { 102, "violet" }, { 118, "orchid" }, { 132, "rose" }, { 144, "coral" }, { 156, "flame" }, { 168, "ember" }, { 180, "glaze" }, { 192, "amber" } }
  for y = 0, GROUND do c:rect(0, y, W, 1, band(sky, y)) end
  for n = 0, 46 do
    local x, y = (n * 97 + 23) % W, (n * 41 + 5) % 78
    c:set(x, y, n % 3 == 0 and "butter" or "lilac")
    if n % 9 == 4 then for _, d in ipairs({ { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }) do c:set(x + d[1], y + d[2], "lilac") end; c:set(x, y, "white") end
  end
  -- 달과 달무리.
  local mx, my = 372.5, 40.5
  c:ellipse(mx, my, 31, 31, "plum", function(_, y) return y < 48 end)
  c:ellipse(mx, my, 23, 23, "grape")
  c:ellipse(mx, my, 17.6, 17.6, "butter"); c:ellipse(mx, my, 16.6, 16.6, "white", function(x, y) return (x - mx - 4) ^ 2 + (y - my - 4) ^ 2 > 17 ^ 2 end)
  for _, p in ipairs({ { 6, -5, 3.4 }, { -3, 5, 2.6 }, { 8, 7, 2.2 }, { -8, -3, 1.6 } }) do c:ellipse(mx + p[1], my + p[2], p[3], p[3], "sand") end
  -- 구름. 아래에서 노을을 받아 밑면이 밝다.
  local function cloud(x, base, puffs)
    for step, tone in ipairs({ { 0, "coral" }, { 2, "rose" }, { 4, "violet" } }) do
      for _, p in ipairs(puffs) do
        c:ellipse(x + p[1], base - p[2] - tone[1] * 0.4, p[3] - (step - 1) * 0.5, p[3] * 0.7, tone[2], function(_, y) return y <= base - tone[1] end)
      end
    end
  end
  cloud(70, 92, { { 0, 2, 15.4 }, { 20, 7, 20.4 }, { 44, 4, 17.4 }, { 62, 0, 11.4 } })
  cloud(286, 78, { { 0, 0, 10.4 }, { 15, 4, 14.4 }, { 33, 2, 12.4 }, { 47, 0, 8.4 } })
  cloud(410, 92, { { 0, 2, 13.4 }, { 20, 7, 18.4 }, { 42, 3, 15.4 } })

  -- 먼 지붕들은 윤곽만 있다.
  local function far(x, top, wide, peak)
    c:rect(x, top, wide, GROUND - top, "plum")
    for n = 0, wide // 2 do if n * peak // 2 < 40 then c:rect(x - 2 + n, top - 1 - n * peak // 2, wide + 4 - n * 2, 1, "plum") end end
    for n = 0, 5 do if (n * 3 + x) % 4 < 2 then c:rect(x + 5 + n % 3 * 9, top + 7 + n // 3 * 12, 3, 4, "amber") end end
  end
  for n, one in ipairs({ { -8, 126, 40, 1 }, { 40, 118, 34, 2 }, { 84, 130, 44, 1 }, { 140, 116, 30, 2 }, { 180, 128, 42, 1 }, { 232, 120, 34, 2 }, { 276, 130, 46, 1 }, { 330, 118, 32, 2 }, { 372, 128, 40, 1 }, { 420, 116, 34, 2 }, { 456, 128, 40, 1 } }) do
    far(one[1], one[2], one[3], one[4])
  end

  -- 가까운 집. 기와를 얹은 지붕, 다락 창, 불 켜진 창과 화분이 있다.
  local function lit(x, y, wide, tall, on, box)
    c:rect(x - 1, y - 1, wide + 2, tall + 2, "ink")
    c:rect(x, y, wide, tall, on and "amber" or "slate")
    if on then c:rect(x, y, wide, tall // 2, "lemon"); c:rect(x + 1, y + 1, 2, 2, "butter") else c:line(x + 1, y + 4, x + 4, y + 1, "steel") end
    c:rect(x + wide // 2, y, 1, tall, "ink"); c:rect(x, y + tall // 2, wide, 1, "ink")
    c:rect(x - 2, y + tall + 1, wide + 4, 1, "honey")
    if box then
      c:rect(x - 2, y + tall + 2, wide + 4, 3, "wood"); c:rect(x - 2, y + tall + 4, wide + 4, 1, "bark")
      for n = 0, wide + 3 do c:set(x - 2 + n, y + tall + (n % 3 == 1 and 0 or 1), n % 3 == 1 and "rose" or "leaf") end
    end
  end
  local function smoke(x, y)
    for n, r in ipairs({ 2.4, 3.4, 4.4, 3.4 }) do c:ellipse(x + n * 3 + n * n * 0.6, y - n * 7, r, r * 0.8, n < 3 and "lilac" or "violet") end
  end
  local function house(x, wide, eave, rise, wall, shade, tile, tileDark, tileLight, seed)
    local mid = x + wide / 2
    c:rect(x, eave, wide, GROUND - eave, wall); c:rect(x + wide - 5, eave, 5, GROUND - eave, shade); c:rect(x, eave, wide, 3, shade)
    c:rect(x - 1, eave, 1, GROUND - eave, "ink"); c:rect(x + wide, eave, 1, GROUND - eave, "ink")
    -- 굴뚝은 지붕 뒤에서 올라온다.
    local cx = math.floor(x + wide * (seed % 2 == 0 and 0.74 or 0.24))
    c:rect(cx - 1, eave - rise + 2, 11, rise, "ink"); c:rect(cx, eave - rise + 3, 9, rise, "cocoa"); c:rect(cx + 6, eave - rise + 3, 3, rise, "bark"); c:rect(cx - 2, eave - rise, 13, 4, "ink"); c:rect(cx - 1, eave - rise + 1, 11, 2, "wood")
    if seed % 3 ~= 1 then smoke(cx + 3, eave - rise) end
    -- 지붕. 줄마다 기와 끝을 반 칸씩 어긋나게 둥글린다.
    for row = 0, rise do
      local reach = wide / 2 + 5 - row * (wide / 2 - 9) / rise
      local left, right = math.floor(mid - reach + 0.5), math.floor(mid + reach + 0.5)
      local y = eave - row
      c:rect(left - 1, y, right - left + 3, 1, "ink"); c:rect(left, y, right - left + 1, 1, tile)
      if row % 5 == 0 then c:rect(left, y, right - left + 1, 1, tileDark)
      elseif row % 5 == 1 then for px = left, right do if (px + row // 5 * 4) % 8 == 0 then c:set(px, y, tileDark) end end
      elseif row % 5 == 4 then for px = left, right do if (px + row // 5 * 4) % 8 < 4 and px < mid + 6 then c:set(px, y, tileLight) end end end
      if row % 5 ~= 0 and (left + row) % 2 == 0 then c:set(right, y, tileDark) end
    end
    c:rect(math.floor(mid - 10), eave - rise - 2, 21, 3, "ink"); c:rect(math.floor(mid - 9), eave - rise - 1, 19, 1, tileLight)
    c:rect(x - 5, eave + 1, wide + 10, 2, "ink")
    -- 다락 창.
    local dx = math.floor(mid) - 8
    if rise > 26 then
      local dy = eave - 20
      for n = 0, 9 do c:rect(dx + 8 - n, dy - 10 + n, n * 2 + 1, 1, "ink"); if n > 1 then c:rect(dx + 9 - n, dy - 10 + n, n * 2 - 1, 1, tileLight) end end
      c:rect(dx, dy, 17, 16, "ink"); c:rect(dx + 1, dy, 15, 15, wall); lit(dx + 4, dy + 2, 9, 9, seed % 4 ~= 2)
    end
    for row = 0, 2 do for n = 0, (wide - 26) // 24 do
      lit(x + 9 + n * 24, eave + 11 + row * 30, 11, 14, (row * 2 + n * 3 + seed) % 5 < 3, row == 0)
    end end
  end
  house(-26, 78, 126, 34, "cocoa", "bark", "slate", "coal", "steel", 1)
  house(66, 66, 138, 30, "wood", "cocoa", "wine", "bark", "red", 2)
  house(214, 82, 132, 36, "slate", "coal", "ocean", "navy", "azure", 4)
  house(312, 62, 140, 28, "cocoa", "bark", "slate", "coal", "steel", 5)
  house(392, 70, 128, 34, "wood", "cocoa", "wine", "bark", "red", 6)
  house(476, 40, 138, 28, "slate", "coal", "ocean", "navy", "azure", 7)
  -- 시계탑. 문 여는 시각을 가리킨다.
  do
    local x = 150
    c:rect(x - 1, 92, 42, GROUND - 92, "ink"); c:rect(x, 92, 40, GROUND - 92, "oak"); c:rect(x + 33, 92, 7, GROUND - 92, "wood"); c:rect(x, 92, 2, GROUND - 92, "honey")
    for row = 0, 9 do for n = 0, 3 do c:rect(x + 3 + n * 9 + row % 2 * 4, 134 + row * 7, 5, 1, "wood") end end
    c:rect(x - 5, 88, 50, 6, "ink"); c:rect(x - 4, 89, 48, 3, "honey"); c:rect(x - 4, 89, 48, 1, "sand"); c:rect(x - 4, 92, 48, 1, "wood")
    for n = 0, 33 do local reach = 23 * (1 - n / 34) ^ 0.8; c:rect(math.floor(x + 20 - reach) - 1, 87 - n, math.floor(reach * 2) + 3, 1, "ink"); c:rect(math.floor(x + 20 - reach), 87 - n, math.floor(reach * 2) + 1, 1, n % 6 == 0 and "pine" or "moss"); if n % 6 == 5 then c:rect(math.floor(x + 20 - reach), 87 - n, math.floor(reach), 1, "leaf") end end
    c:rect(x + 19, 44, 2, 12, "ink"); c:ellipse(x + 19.5, 43, 2.6, 2.6, "ink"); c:ellipse(x + 19.5, 43, 1.6, 1.6, "amber")
    c:ellipse(x + 19.5, 112, 15.6, 15.6, "ink"); c:ellipse(x + 19.5, 112, 14.4, 14.4, "honey"); c:ellipse(x + 19.5, 112, 12.4, 12.4, "butter"); c:ellipse(x + 19.5, 113, 11.4, 11.4, "cream")
    for n = 0, 11 do local a = n * math.pi / 6; c:set(x + 19.5 + math.cos(a) * 10, 112.5 + math.sin(a) * 10, "wood") end
    c:rect(x + 19, 104, 2, 9, "ink"); c:line(x + 14, 116, x + 19, 112, "ink", 2)
  end
  -- 지붕 위 고양이.
  c:stamp(246, 89, { ".#.#.......", ".###.......", ".###.....#.", ".####.....#", "..######..#", "..#######.#", "..########.", "..#.##.#...", }, { ["#"] = "ink" })

  -- 전구 줄과 색 깃발. 처진 줄이 세 번 이어진다.
  local bulbs = { "lemon", "coral", "aqua", "sprout" }
  for x = 0, W - 1 do
    local phase = (x % 160) / 160
    local y = 52 + math.floor(26 * 4 * phase * (1 - phase) * 0.62 + 0.5)
    c:set(x, y, "ink"); c:set(x, y + 1, "ink")
    if x % 20 == 10 then
      local color = bulbs[x // 20 % 4 + 1]
      c:rect(x - 1, y + 2, 3, 2, "slate"); c:ellipse(x, y + 7, 3.4, 3.8, "ink"); c:ellipse(x, y + 7, 2.4, 2.8, color); c:rect(x - 1, y + 5, 1, 2, "white")
    end
  end
  -- 가로등. 양옆에서 길을 비춘다.
  for _, x in ipairs({ 14, 462 }) do
    c:rect(x - 1, 150, 5, GROUND - 140, "ink"); c:rect(x, 150, 2, GROUND - 140, "steel"); c:rect(x + 2, 150, 1, GROUND - 140, "slate")
    c:rect(x - 4, GROUND + 4, 11, 7, "ink"); c:rect(x - 3, GROUND + 5, 9, 4, "slate"); c:rect(x - 3, GROUND + 5, 9, 1, "silver")
    c:box(x - 7, 128, 17, 23, "ink"); c:rect(x - 5, 131, 13, 17, "amber"); c:rect(x - 5, 131, 13, 9, "lemon"); c:rect(x - 2, 133, 5, 11, "butter"); c:rect(x + 1, 131, 1, 17, "ink")
    c:rect(x - 9, 126, 21, 3, "ink"); c:rect(x - 5, 123, 13, 3, "ink"); c:rect(x - 1, 120, 5, 3, "ink"); c:rect(x - 8, 127, 19, 1, "steel")
  end

  -- 돌길. 앞으로 올수록 돌이 커지고, 가로등 밑은 불빛이 물든다.
  c:rect(0, GROUND, W, H - GROUND, "ink"); c:rect(0, GROUND, W, 3, "steel"); c:rect(0, GROUND, W, 1, "silver"); c:rect(0, GROUND + 3, W, 1, "coal")
  local y = GROUND + 5
  for row, tall in ipairs({ 5, 6, 7, 9, 11, 13, 14 }) do
    local wide = tall * 2 + 3
    for n = -1, W // wide + 1 do
      local x = n * wide + row * 11 % wide
      local warm = math.min(math.abs(x + wide / 2 - 16), math.abs(x + wide / 2 - 464)) < 70 - row * 4
      local face, top, low = warm and "cocoa" or "slate", warm and "oak" or "steel", warm and "bark" or "coal"
      c:box(x, y, wide - 1, tall - 1, face); c:rect(x + 2, y, wide - 6, 1, top); c:rect(x + 1, y + tall - 2, wide - 3, 1, low)
      if (n * 7 + row * 5) % 6 == 0 then c:rect(x + 4, y + tall // 2, wide // 3, 1, low) end
    end
    y = y + tall
  end
  for _, one in ipairs({ { 14, 210, 1 }, { 462, 210, 1 } }) do c:rect(one[1] - 4, GROUND + 4, 11, 7, "ink"); c:rect(one[1] - 3, GROUND + 5, 9, 4, "slate"); c:rect(one[1] - 3, GROUND + 5, 9, 1, "silver") end
  save("home-street", c)
end

-- ---------- 가게 앞면의 조각들
local function awning(c, x, y, wide, tall, colors)
  local stripe = 12
  for col = 0, wide - 1 do
    local at = (col // stripe) % 2
    local face, low = at == 0 and colors[1] or "cream", at == 0 and colors[2] or "sand"
    local flare = math.floor((1 - math.min(col, wide - 1 - col) / 6) * 6)
    c:rect(x + col, y + math.max(0, flare), 1, tall - math.max(0, flare), face)
    c:rect(x + col, y + tall - 7, 1, 1, low)
    -- 아래 끝은 물결 모양 천 자락.
    local drop = ({ 2, 4, 5, 6, 6, 6, 6, 6, 6, 5, 4, 2 })[col % stripe + 1]
    c:rect(x + col, y + tall - 6, 1, drop, face); c:rect(x + col, y + tall - 6 + drop - 2, 1, 2, low)
    c:rect(x + col, y + tall - 6 + drop, 1, 6 - drop, nil)
  end
  c:rect(x + 6, y, wide - 12, 1, "white")
end
local function planks(c, x, y, wide, tall, light, face, dark)
  c:rect(x, y, wide, tall, face); c:rect(x, y, wide, 1, light); c:rect(x, y + tall - 1, wide, 1, dark)
  for row = y + 8, y + tall - 3, 8 do c:rect(x, row, wide, 1, dark) end
  for n = 0, wide * tall // 260 do c:rect(x + 4 + (n * 37) % math.max(1, wide - 12), y + 3 + (n * 8) % math.max(1, tall - 5), 6, 1, dark) end
end
local function lantern(c, x, y, color, low)
  c:rect(x + 3, y - 4, 1, 4, "ink"); c:box(x, y, 8, 11, color); c:rect(x + 6, y + 1, 1, 9, low); c:rect(x + 2, y + 2, 2, 6, "butter")
  c:rect(x + 1, y - 1, 6, 1, "bark"); c:rect(x + 1, y + 11, 6, 1, "bark")
end
-- 셔터. 골이 진 철판에 사슬 두 줄이 걸렸다. 자물쇠는 화면에서 따로 얹어 흔든다.
local function shutter(c, x, y, wide, tall, chains)
  c:rect(x, y, wide, tall, "slate")
  for row = y, y + tall - 1, 6 do
    c:rect(x, row, wide, 1, "silver"); c:rect(x, row + 1, wide, 2, "steel"); c:rect(x, row + 5, wide, 1, "coal")
  end
  c:rect(x, y, wide, 3, "coal"); c:rect(x, y, 2, tall, "coal"); c:rect(x + wide - 2, y, 2, tall, "coal")
  c:rect(x, y + tall - 6, wide, 6, "steel"); c:rect(x, y + tall - 6, wide, 1, "mist"); c:rect(x, y + tall - 1, wide, 1, "ink")
  -- 사슬. 눕힌 고리와 세운 고리가 번갈아 걸린다.
  local link = lib.canvas(wide, tall)
  for _, chain in ipairs(chains) do
    local from, to = chain[1], chain[2]
    for at = 0, wide - 4, 7 do
      local ly = math.floor(from + (to - from) * at / wide + 0.5)
      if at // 7 % 2 == 0 then
        link:box(at, ly - 2, 9, 6, "silver"); link:rect(at + 1, ly - 2, 7, 1, "white"); link:rect(at + 2, ly, 5, 2, nil); link:rect(at + 1, ly + 3, 7, 1, "steel")
      else link:rect(at, ly, 9, 2, "mist"); link:rect(at, ly + 1, 9, 1, "steel") end
    end
  end
  link:outline()
  c:paste(link, x, y)
end

-- 나무 벽. 등불 둘레만 밝다.
local function wall(c, x, y, wide, tall, back, line, glow, lamps)
  c:rect(x, y, wide, tall, back)
  for at = x + 7, x + wide - 2, 8 do c:rect(at, y, 1, tall, line) end
  for _, lamp in ipairs(lamps) do
    c:ellipse(lamp + 3.5, y + 14, 15, 13, glow, function(px, py) return px >= x and px < x + wide and py >= y and py < y + tall end)
  end
end
-- 간판. 글자와 번호는 화면에서 얹는다.
local function board(c, x, wide)
  local one = lib.canvas(c.width, c.height)
  one:rect(x + 9, 26, 3, 9, "steel"); one:rect(x + wide - 12, 26, 3, 9, "steel")
  one:box(x, 1, wide, 30, "wood"); one:box(x + 1, 2, wide - 2, 28, "cocoa"); one:rect(x + 2, 1, wide - 4, 1, "honey"); one:rect(x + 2, 29, wide - 4, 1, "bark")
  for _, px in ipairs({ x + 3, x + wide - 6 }) do one:rect(px, 4, 2, 2, "amber"); one:rect(px, 25, 2, 2, "amber") end
  one:outline(); c:paste(one, 0, 0)
end

-- ---------- 스테이지 노점 96×163. 번호, 슬라임, 음식, 별은 화면에서 얹는다.
--   0~31 간판, 16~42 차양, 40~70 가게 안, 70~133 진열장 두 칸, 133~163 받침
local stalls = { earth = { "grass", "leaf" }, water = { "sky", "ocean" }, fire = { "coral", "red" }, lightning = { "amber", "ember" } }
for name, colors in pairs(stalls) do
  local function base()
    local c = lib.canvas(96, 163)
    c:rect(4, 38, 88, 124, "oak"); c:rect(4, 38, 3, 124, "honey"); c:rect(89, 38, 3, 124, "wood")
    return c
  end
  local function front(c)
    local top = lib.canvas(96, 163); awning(top, 1, 16, 94, 28, colors); top:outline(); c:paste(top, 0, 0); board(c, 26, 44)
    c:outline(); c:rect(1, 162, 94, 1, "ink")
    return c
  end
  local c = base()
  wall(c, 8, 38, 80, 34, "cocoa", "bark", "wood", { 12, 76 })
  lantern(c, 12, 50, "coral", "red"); lantern(c, 76, 50, "coral", "red")
  c:rect(4, 70, 88, 5, "sand"); c:rect(4, 70, 88, 1, "cream"); c:rect(4, 75, 88, 1, "wood")
  c:rect(8, 76, 80, 57, "bark"); c:rect(8, 76, 80, 1, "ink"); c:rect(8, 76, 1, 57, "ink")
  for _, y in ipairs({ 101, 130 }) do c:rect(8, y, 80, 3, "honey"); c:rect(8, y, 80, 1, "sand"); c:rect(8, y + 3, 80, 1, "wood") end
  planks(c, 4, 134, 88, 28, "sand", "honey", "oak")
  -- 별이 놓이는 파인 판.
  c:box(13, 136, 70, 23, "oak"); c:box(14, 137, 68, 22, "bark"); c:rect(16, 158, 64, 1, "cream")
  save("ui-stall-" .. name, front(c))

  local shut = base()
  shutter(shut, 7, 40, 82, 122, { { 34, 70 }, { 70, 34 } })
  save("ui-stall-" .. name .. "-shut", front(shut))
end

-- ---------- 모드 가게 184×150. 낮 가게는 일터, 밤 가게는 밤새 여는 포장마차다.
--   0~31 간판, 26~56 차양, 50~112 창, 118~149 앞판
local function shop(colors, back, line, glow, lamp, score)
  local c = lib.canvas(184, 150)
  c:rect(6, 44, 172, 105, "oak"); c:rect(6, 44, 3, 105, "honey"); c:rect(175, 44, 3, 105, "wood")
  wall(c, 12, 50, 160, 66, back, line, glow, { 60, 116 })
  -- 뒤 선반에 병. 별을 세는 가게는 오른쪽 선반 대신 점수판을 매단다.
  local bottles = { { 22, "sky" }, { 31, "coral" }, { 41, "lime" }, { 133, "violet" }, { 143, "amber" }, { 153, "sky" } }
  c:rect(20, 82, 34, 3, "oak"); c:rect(20, 85, 34, 1, "ink")
  if score then
    bottles = { bottles[1], bottles[2], bottles[3] }
    c:rect(134, 50, 1, 8, "ink"); c:rect(162, 50, 1, 8, "ink")
    c:box(125, 57, 47, 21, "ink"); c:box(126, 58, 45, 19, "honey"); c:box(126, 58, 45, 18, "cream"); c:rect(128, 58, 41, 1, "white")
  else c:rect(130, 82, 34, 3, "oak"); c:rect(130, 85, 34, 1, "ink") end
  for n, one in ipairs(bottles) do
    local tall = n % 2 == 0 and 9 or 12
    c:box(one[1], 82 - tall, 8, tall, one[2]); c:rect(one[1] + 2, 80 - tall, 4, 2, "sand"); c:rect(one[1] + 1, 84 - tall, 1, tall - 4, "white")
  end
  lantern(c, 60, 64, lamp[1], lamp[2]); lantern(c, 116, 64, lamp[1], lamp[2])
  c:rect(6, 112, 172, 5, "sand"); c:rect(6, 112, 172, 1, "cream"); c:rect(6, 117, 172, 1, "wood")
  planks(c, 6, 118, 172, 31, "sand", "honey", "oak")
  return c
end
local function front(c, colors)
  local top = lib.canvas(184, 150); awning(top, 2, 26, 180, 30, colors); top:outline(); c:paste(top, 0, 0); board(c, 22, 140)
  c:outline(); c:rect(2, 149, 180, 1, "ink")
  return c
end
-- 가게 앞. 낮 가게는 채소 상자를, 밤 가게는 둥근 의자를 내놓는다.
local function crate(c, x, heap)
  local one = lib.canvas(c.width, c.height)
  heap(one, x)
  one:rect(x, 129, 46, 18, "wood")
  for _, y in ipairs({ 129, 135, 141 }) do one:rect(x, y, 46, 1, "oak"); one:rect(x, y + 5, 46, 1, "bark") end
  for _, px in ipairs({ x, x + 42 }) do one:rect(px, 128, 4, 20, "oak"); one:rect(px, 128, 1, 20, "sand"); one:rect(px + 1, 131, 2, 2, "bark"); one:rect(px + 1, 143, 2, 2, "bark") end
  one:outline(); c:paste(one, 0, 0)
end
local function round(c, x, y, r, dark, face, light)
  c:ellipse(x, y, r, r, dark); c:ellipse(x - 0.6, y - 0.8, r - 1, r - 1, face); c:rect(math.floor(x - r * 0.5), math.floor(y - r * 0.6), 2, 1, light)
end
local function stool(c, x)
  local one = lib.canvas(c.width, c.height)
  for _, px in ipairs({ x + 4, x + 17 }) do one:rect(px, 133, 3, 15, "oak"); one:rect(px, 133, 1, 15, "honey") end
  one:rect(x + 5, 141, 14, 2, "wood")
  one:rect(x + 1, 126, 22, 7, "red"); one:rect(x, 127, 24, 5, "red"); one:rect(x + 1, 126, 22, 2, "coral"); one:rect(x + 3, 126, 8, 1, "blush"); one:rect(x + 1, 131, 22, 2, "wine")
  one:outline(); c:paste(one, 0, 0)
end
local day, night = { "grass", "leaf" }, { "violet", "plum" }
do
  local c = shop(day, "wood", "cocoa", "oak", { "coral", "red" }, true)
  crate(c, 14, function(one, x)
    for _, p in ipairs({ { 9, 126, 7.4 }, { 37, 126, 7.4 }, { 23, 124, 8.4 } }) do
      round(one, x + p[1], p[2], p[3], "leaf", "grass", "lime"); one:line(x + p[1], p[2] - 5, x + p[1], p[2] + 5, "sprout"); one:line(x + p[1] - 4, p[2] - 2, x + p[1], p[2] + 2, "sprout"); one:line(x + p[1] + 4, p[2] - 2, x + p[1], p[2] + 2, "sprout")
    end
  end)
  crate(c, 69, function(one, x)
    for n = 0, 4 do
      local px = x + 5 + n * 8
      one:rect(px, 121, 6, 9, "ember"); one:rect(px, 121, 2, 9, "amber"); one:rect(px + 5, 121, 1, 9, "wood"); one:rect(px + 2, 125, 3, 1, "wood")
      one:rect(px + 2, 117, 2, 4, "grass"); one:rect(px, 116, 2, 3, "leaf"); one:rect(px + 4, 116, 2, 3, "sprout")
    end
  end)
  crate(c, 124, function(one, x)
    for n, p in ipairs({ { 9, 126 }, { 18, 126 }, { 28, 126 }, { 37, 126 }, { 14, 121 }, { 23, 120 }, { 32, 121 } }) do
      round(one, x + p[1], p[2], 5.4, "wine", "red", "blush"); one:rect(x + p[1] - 2, p[2] - 5, 4, 1, "grass"); one:set(x + p[1] + 2, p[2], "butter"); one:set(x + p[1] - 2, p[2] + 2, "butter")
    end
  end)
  save("ui-shop-shift", front(c, day))
end
do
  local c = shop(night, "slate", "coal", "steel", { "lilac", "violet" })
  for n = 0, 3 do stool(c, 18 + n * 41) end
  save("ui-shop-endless", front(c, night))
end
do
  local c = shop(night, "slate", "coal", "steel", { "lilac", "violet" })
  shutter(c, 9, 48, 166, 101, { { 24, 70 }, { 70, 24 } })
  save("ui-shop-endless-shut", front(c, night))
end

-- ---------- 큰 자물쇠 44×54. 놋쇠 몸통에 못을 박고 열쇠 구멍을 냈다.
do
  local c = lib.canvas(44, 54)
  -- 고리
  for _, one in ipairs({ { 14, "steel" }, { 13, "silver" } }) do c:ellipse(21.5, 17, one[1], one[1] + 1, one[2]) end
  c:rect(8, 17, 28, 14, "silver"); c:rect(8, 17, 2, 14, "mist"); c:rect(33, 17, 3, 14, "steel")
  c:ellipse(21.5, 17, 7.5, 8.5, nil); c:rect(14, 17, 16, 14, nil); c:rect(13, 17, 1, 14, "steel")
  c:line(11, 10, 15, 5, "white", 2)
  -- 몸통
  c:box(2, 24, 40, 28, "ember"); c:box(2, 24, 40, 26, "amber"); c:box(3, 25, 36, 23, "lemon"); c:rect(5, 27, 34, 21, "amber")
  c:rect(4, 24, 36, 1, "butter"); c:rect(2, 26, 1, 20, "butter"); c:rect(5, 27, 9, 2, "white"); c:rect(5, 29, 2, 5, "white")
  for _, p in ipairs({ { 36, 27 }, { 5, 45 }, { 36, 45 } }) do c:rect(p[1], p[2], 3, 3, "honey"); c:set(p[1], p[2], "butter") end
  c:ellipse(21.5, 35, 5, 5, "cocoa"); c:rect(20, 38, 4, 9, "cocoa"); c:rect(19, 44, 6, 3, "cocoa"); c:ellipse(21.5, 35, 3, 3, "ink"); c:rect(21, 37, 2, 9, "ink")
  c:outline()
  save("ui-lock", c)
end
