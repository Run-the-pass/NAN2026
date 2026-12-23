-- 링크를 공유할 때 보이는 표지. 게임 그림을 그대로 모아 붙인다.
local dir = app.params["dir"]
local lib = dofile(dir .. "/lib.lua")
local c = lib.canvas(300, 158)
local function put(file, x, y, tag)
  local sprite = app.open(dir .. "/" .. file .. ".aseprite")
  local frame = 1
  for _, one in ipairs(sprite.tags) do if one.name == tag then frame = one.fromFrame.frameNumber end end
  local flat = Image(sprite.width, sprite.height, ColorMode.RGB)
  flat:drawSprite(sprite, frame)
  c.image:drawImage(flat, Point(x, y))
  sprite:close()
end
put("home-bg", -90, -86)
for at, one in ipairs({ "chief", "slime-water", "slime-fire", "slime-lightning", "slime-earth" }) do
  -- 점장 그림은 모자 때문에 위로 20칸, 양옆으로 10칸 넓다. 로고를 가리지 않게 맨 왼쪽에 서되, 모자가 잘리지 않는 자리다.
  local wide = one == "chief"
  put(one, 2 + (at - 1) * 64 - (wide and 4 or 0), 116 - (wide and 20 or 0), "happy")
end
-- 그림은 네 배로 키우고, 매끈한 로고는 그 위에 얹는다.
c.image:resize(1200, 632)
local logo = Image { fromFile = dir .. "/titles/logo.png" }
logo:resize { width = 760, height = 760 * logo.height // logo.width, method = "bilinear" }
c.image:drawImage(logo, Point(220, -4))
c.width, c.height = 1200, 632
lib.save(dir .. "/cover.aseprite", { { "still", 100, { c } } })
