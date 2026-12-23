-- 그림마다 쓴 색, 반투명 칸 수, 지글거리는 칸 수를 적어 준다. build.mjs가 읽는다.
--   외톨이: 여덟 이웃 어디에도 같은 색이 없는 칸
--   턱: 위아래(좌우) 줄은 나란한데 혼자 한 칸 나오거나 들어간 바깥 윤곽
local pc = app.pixelColor
local function lone(image)
  local count = 0
  for y = 0, image.height - 1 do for x = 0, image.width - 1 do
    local own, near = image:getPixel(x, y), false
    if pc.rgbaA(own) > 0 then
      for v = math.max(0, y - 1), math.min(image.height - 1, y + 1) do for u = math.max(0, x - 1), math.min(image.width - 1, x + 1) do
        near = near or (u ~= x or v ~= y) and image:getPixel(u, v) == own
      end end
      if not near then count = count + 1 end
    end
  end end
  return count
end
local function bumps(image)
  local count = 0
  local function edges(lines, length, filled)
    local first, last = {}, {}
    for line = 0, lines - 1 do for at = 0, length - 1 do
      if filled(line, at) then first[line] = first[line] or at; last[line] = at end
    end end
    for _, edge in ipairs({ first, last }) do for line = 1, lines - 2 do
      if edge[line] and edge[line - 1] and edge[line - 1] == edge[line + 1] and math.abs(edge[line] - edge[line - 1]) == 1 then count = count + 1 end
    end end
  end
  edges(image.height, image.width, function(y, x) return pc.rgbaA(image:getPixel(x, y)) > 0 end)
  edges(image.width, image.height, function(x, y) return pc.rgbaA(image:getPixel(x, y)) > 0 end)
  return count
end
for path in app.params.list:gmatch("[^|]+") do
  local image = Image { fromFile = path }
  if image.colorMode ~= ColorMode.RGB then
    local sprite = app.open(path)
    app.command.ChangePixelFormat { format = "rgb" }
    image = Image(sprite)
    sprite:close()
  end
  local seen, list, soft = {}, {}, 0
  for pixel in image:pixels() do
    local v = pixel()
    local a = pc.rgbaA(v)
    if a > 0 and a < 255 then soft = soft + 1 end
    if a > 0 and not seen[v] then
      seen[v] = true
      list[#list + 1] = string.format("%02x%02x%02x", pc.rgbaR(v), pc.rgbaG(v), pc.rgbaB(v))
    end
  end
  print(path .. "\t" .. table.concat(list, ",") .. "\t" .. soft .. "\t" .. lone(image) .. "\t" .. bumps(image))
end
