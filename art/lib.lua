-- 모든 그림이 함께 쓰는 팔레트와 그리기 도구. Aseprite에서 실행한다.
--
-- 규칙
--   한 칸은 32px이다. 그림은 이 크기 그대로 쓰고 게임에서는 정수배로만 키운다.
--   색은 아래 팔레트에 있는 것만 쓰고, 반투명 픽셀은 두지 않는다.
--   바깥선은 1px `ink`, 빛은 왼쪽 위에서 온다.
local lib = {}

local hex = {
  ink = "1a1423", night = "241c2f", coal = "2f2538", slate = "4a4058", steel = "716a82", silver = "a5a3b5", mist = "d3d5de", white = "ffffff",
  bark = "3d2430", cocoa = "5c3338", wood = "8a4b3c", oak = "b56f45", honey = "dc9a55", sand = "f2c98a", cream = "fdf0cf",
  wine = "8c1f3a", red = "d6343f", coral = "f2664f", ember = "f58a2c", amber = "fbb634", lemon = "fde65a", butter = "fff6a8",
  pine = "1b3a2c", moss = "2c5a36", leaf = "4b8f3a", grass = "68aa3c", lime = "86c440", sprout = "c6e35a",
  navy = "1d3f73", ocean = "1f78b8", azure = "2a97cf", sky = "38b5e0", aqua = "82e0ec", foam = "d2f7f2",
  plum = "5b2a7a", violet = "9a4fd6", lilac = "cf9bf2", rose = "e0608c", blush = "f8a5b5",
  -- 음식과 슬라임의 명암을 잇는 사이 색. 이웃한 두 색 사이에만 놓아 층이 부드럽게 넘어가게 한다.
  russet = "a05d41", toast = "c98550", wheat = "e8b26f", vanilla = "f9deac", pearl = "eceef2",
  berry = "b32a3e", scarlet = "e54c47", salmon = "f79a80", rust = "dd6a2b", glaze = "f8a030", gold = "fccd48",
  leek = "a7d44f", celery = "e2ee83", petal = "ec84a4", milk = "fcd3d6",
  brook = "31a6d8", surf = "5dcbe6", flame = "f47a3c", straw = "feee80", fern = "5a9d3b", clover = "78b83e",
  -- 저녁 하늘의 사이 색.
  dusk = "3c3578", grape = "7a3ca8", orchid = "bf58b2",
  -- 바닥과 벽. 채도를 낮춰 재료와 슬라임이 앞으로 나오게 한다.
  floor1 = "6e4a45", floor2 = "65423f", floor3 = "583838", plaster = "879e9b", plaster2 = "637e81",
}
lib.hex = hex

local colors = {}
for name, value in pairs(hex) do
  colors[name] = app.pixelColor.rgba(
    tonumber(value:sub(1, 2), 16), tonumber(value:sub(3, 4), 16), tonumber(value:sub(5, 6), 16), 255)
end
lib.colors = colors
local CLEAR = app.pixelColor.rgba(0, 0, 0, 0)

local Canvas = {}
Canvas.__index = Canvas
function lib.canvas(width, height)
  return setmetatable({ image = Image(width, height, ColorMode.RGB), width = width, height = height }, Canvas)
end

function Canvas:set(x, y, color)
  x, y = math.floor(x + 0.5), math.floor(y + 0.5)
  if x < 0 or y < 0 or x >= self.width or y >= self.height then return end
  self.image:drawPixel(x, y, color and colors[color] or CLEAR)
end
function Canvas:get(x, y)
  if x < 0 or y < 0 or x >= self.width or y >= self.height then return CLEAR end
  return self.image:getPixel(x, y)
end
function Canvas:filled(x, y) return app.pixelColor.rgbaA(self:get(x, y)) > 0 end
function Canvas:is(x, y, color) return self:get(x, y) == colors[color] end

function Canvas:rect(x, y, width, height, color)
  for row = y, y + height - 1 do for col = x, x + width - 1 do self:set(col, row, color) end end
end
-- 위에서 아래로 번지는 네모. 색을 고른 높이로 나눠 칠한다.
function Canvas:fade(x, y, width, height, list)
  for row = 0, height - 1 do self:rect(x, y + row, width, 1, list[row * #list // height + 1]) end
end
-- 모서리를 한 칸씩 깎은 네모.
function Canvas:box(x, y, width, height, color)
  self:rect(x + 1, y, width - 2, height, color)
  self:rect(x, y + 1, width, height - 2, color)
end
function Canvas:ellipse(cx, cy, rx, ry, color, test)
  for y = math.floor(cy - ry), math.ceil(cy + ry) do
    for x = math.floor(cx - rx), math.ceil(cx + rx) do
      local dx, dy = (x - cx) / rx, (y - cy) / ry
      if dx * dx + dy * dy <= 1 and (not test or test(x, y)) then self:set(x, y, color) end
    end
  end
end
function Canvas:line(x1, y1, x2, y2, color, thick)
  local steps = math.max(math.abs(x2 - x1), math.abs(y2 - y1), 1)
  for at = 0, steps do
    local x, y = x1 + (x2 - x1) * at / steps, y1 + (y2 - y1) * at / steps
    for a = 0, (thick or 1) - 1 do for b = 0, (thick or 1) - 1 do self:set(x + a, y + b, color) end end
  end
end
function Canvas:poly(points, color)
  local top, bottom = 999, -999
  for _, p in ipairs(points) do top, bottom = math.min(top, p[2]), math.max(bottom, p[2]) end
  for y = math.floor(top), math.ceil(bottom) do
    local cuts = {}
    for i = 1, #points do
      local a, b = points[i], points[i % #points + 1]
      if (a[2] <= y and b[2] > y) or (b[2] <= y and a[2] > y) then
        cuts[#cuts + 1] = a[1] + (y - a[2]) / (b[2] - a[2]) * (b[1] - a[1])
      end
    end
    table.sort(cuts)
    for i = 1, #cuts - 1, 2 do for x = math.floor(cuts[i] + 0.5), math.floor(cuts[i + 1] + 0.5) do self:set(x, y, color) end end
  end
end
-- 글자로 찍는 그림. key는 글자 → 색 이름.
function Canvas:stamp(x, y, rows, key)
  for r, row in ipairs(rows) do
    for c = 1, #row do
      local color = key[row:sub(c, c)]
      if color then self:set(x + c - 1, y + r - 1, color) end
    end
  end
end
function Canvas:paste(other, x, y)
  for row = 0, other.height - 1 do for col = 0, other.width - 1 do
    if other:filled(col, row) and x + col >= 0 and y + row >= 0 and x + col < self.width and y + row < self.height then
      self.image:drawPixel(x + col, y + row, other:get(col, row))
    end
  end end
end
-- 칠해진 모양 바깥으로 1px 테두리. 마지막에 한 번 부른다.
function Canvas:outline(color)
  local edge = {}
  for y = 0, self.height - 1 do for x = 0, self.width - 1 do
    if not self:filled(x, y) and (self:filled(x - 1, y) or self:filled(x + 1, y) or self:filled(x, y - 1) or self:filled(x, y + 1)) then
      edge[#edge + 1] = { x, y }
    end
  end end
  for _, p in ipairs(edge) do self:set(p[1], p[2], color or "ink") end
end

-- 여덟 이웃 어디에도 같은 색이 없는 외톨이 점을, 가장 많은 이웃 색으로 덮는다.
function Canvas:tidy()
  for _ = 1, 2 do for y = 0, self.height - 1 do for x = 0, self.width - 1 do
    if self:filled(x, y) then
      local own, near, best, most = self:get(x, y), {}, nil, 0
      for v = -1, 1 do for u = -1, 1 do if u ~= 0 or v ~= 0 then
        local other = self:get(x + u, y + v)
        near[other] = (near[other] or 0) + 1
        if app.pixelColor.rgbaA(other) > 0 and near[other] > most then best, most = other, near[other] end
      end end end
      if not near[own] and best then self.image:drawPixel(x, y, best) end
    end
  end end end
end

-- 태그 달린 애니메이션을 .aseprite로 저장한다. clips = { { name, 프레임당 ms, { canvas, ... } }, ... }
function lib.save(path, clips)
  local first = clips[1][3][1]
  local sprite = Sprite(first.width, first.height, ColorMode.RGB)
  local palette = Palette(40)
  local names = {}
  for name in pairs(hex) do names[#names + 1] = name end
  table.sort(names)
  palette:resize(#names)
  for at, name in ipairs(names) do palette:setColor(at - 1, Color(colors[name])) end
  sprite:setPalette(palette)
  local at = 0
  local spans = {}
  for _, clip in ipairs(clips) do
    local from = at + 1
    for _, canvas in ipairs(clip[3]) do
      at = at + 1
      if at > #sprite.frames then sprite:newEmptyFrame() end
      sprite.frames[at].duration = clip[2] / 1000
      sprite:newCel(sprite.layers[1], at, canvas.image, Point(0, 0))
    end
    spans[#spans + 1] = { clip[1], from, at }
  end
  for _, span in ipairs(spans) do sprite:newTag(span[2], span[3]).name = span[1] end
  sprite:saveAs(path)
  sprite:close()
end

lib.dir = app.params.dir or "art"
-- 아이콘 하나. 모양("#")만 찍으면 빛은 늘 같은 규칙으로 입힌다. 위 변은 밝고 아래 변은
-- 어둡다. 다른 글자는 key의 색을 그대로 쓴다. 그래야 모든 아이콘이 한 벌로 보인다.
function lib.icon(rows, light, face, dark, key)
  local c = lib.canvas(#rows[1] + 2, #rows + 2)
  local function on(x, y) local row = rows[y]; local one = row and row:sub(x, x); return one and one ~= "" and one ~= "." end
  for y = 1, #rows do for x = 1, #rows[1] do
    local one = rows[y]:sub(x, x)
    if one == "#" then
      c:set(x, y, not on(x, y + 1) and dark or not on(x, y - 1) and light or face)
    elseif key and key[one] then c:set(x, y, key[one]) end
  end end
  c:tidy(); c:outline()
  return c
end

return lib
