// 주방 맵. 글자로 적힌 맵을 설비 목록으로 바꾸고 칸 계산을 맡는다.
import kitchenMap from "./map-data.js";
import {
  allElements,
  allStations,
  slimeTypes,
  stationLabels,
  tilesFor,
  type SlimeElement,
  type SlimeTypeId,
  type StationId,
  type StationInstance,
  type StationInstanceId,
  type TilePosition,
} from "./data.js";

// 그림 한 칸은 32픽셀이고 월드에서는 그 두 배다.
export const TILE_SIZE = 64;
export const MAP_WIDTH = 14;
export const MAP_HEIGHT = 8;

// 맵 글자 한 자가 설비 한 칸이다. #은 벽, .은 바닥.
export const stationTileCodes: Record<StationId, string> = {
  "potato-box": "P",
  "carrot-box": "R",
  "cabbage-box": "A",
  "banana-box": "B",
  "strawberry-box": "Y",
  "mushroom-box": "U",
  stove: "C",
  oven: "O",
  fryer: "F",
  blender: "M",
  submission: "S",
  trash: "X",
  "dish-rack": "D",
  "dish-return": "N",
  washer: "W",
  table: "T",
};

export type KitchenMapData = {
  rows: readonly string[];
  // 슬라임이 설 자리를 속성별로 하나씩 찍는다.
  spawnTiles: Record<SlimeElement, TilePosition>;
};

// 여러 칸짜리 기구도 ID는 가장 위·왼쪽 칸 좌표로 만든다.
export const stationInstanceId = (
  type: StationId,
  { col, row }: TilePosition,
): StationInstanceId => `${type}@${col},${row}`;

export const stationType = (id: StationInstanceId): StationId =>
  id.slice(0, id.indexOf("@")) as StationId;

// 인접 칸을 보는 고정 순서. 위·왼쪽·오른쪽·아래라 같은 맵이면 늘 같은 결과다.
export const neighboursOf = ({ col, row }: TilePosition): TilePosition[] => [
  { col, row: row - 1 },
  { col: col - 1, row },
  { col: col + 1, row },
  { col, row: row + 1 },
];

export const sameTile = (one: TilePosition, two: TilePosition) =>
  one.col === two.col && one.row === two.row;

export const tileKeyOf = ({ col, row }: TilePosition) => `${col},${row}`;

const codeToStation = new Map(
  allStations.map((type) => [stationTileCodes[type], type]),
);

// 맞닿은 같은 종류 타일은 한 대로 묶는다. 세척대·제출대가 2×1인 이유다.
export function stationInstancesForMap(data: KitchenMapData): StationInstance[] {
  const seen = new Set<string>();
  const instances: StationInstance[] = [];
  for (let row = 0; row < data.rows.length; row += 1) {
    for (let col = 0; col < (data.rows[row]?.length ?? 0); col += 1) {
      const type = codeToStation.get(data.rows[row][col]);
      const key = tileKeyOf({ col, row });
      if (!type || seen.has(key)) continue;
      // 한 칸짜리는 붙어 있어도 각각 다른 대다. 테이블 두 대를 나란히
      // 놓는 배치가 흔해서, 여러 칸 기구만 덩어리로 묶는다.
      if (tilesFor(type) === 1) {
        seen.add(key);
        instances.push({
          id: stationInstanceId(type, { col, row }),
          type,
          tiles: [{ col, row }],
        });
        continue;
      }
      // 같은 글자로 이어진 덩어리를 통째로 모은다.
      const tiles: TilePosition[] = [];
      const queue = [{ col, row }];
      seen.add(key);
      while (queue.length > 0) {
        const tile = queue.shift()!;
        tiles.push(tile);
        for (const next of neighboursOf(tile)) {
          const nextKey = tileKeyOf(next);
          if (seen.has(nextKey) || data.rows[next.row]?.[next.col] !== data.rows[row][col]) continue;
          seen.add(nextKey);
          queue.push(next);
        }
      }
      tiles.sort((one, two) => one.row - two.row || one.col - two.col);
      instances.push({ id: stationInstanceId(type, tiles[0]), type, tiles });
    }
  }
  return instances;
}

export const inMap = ({ col, row }: TilePosition) =>
  Number.isInteger(col) &&
  Number.isInteger(row) &&
  col >= 0 &&
  col < MAP_WIDTH &&
  row >= 0 &&
  row < MAP_HEIGHT;

export function validateKitchenMap(data: KitchenMapData) {
  const errors: string[] = [];
  const allowed = new Set(["#", ".", ...Object.values(stationTileCodes)]);
  if (
    data.rows.length !== MAP_HEIGHT ||
    data.rows.some((row) => row.length !== MAP_WIDTH)
  ) {
    errors.push(`맵은 ${MAP_WIDTH}×${MAP_HEIGHT}여야 합니다.`);
    return errors;
  }
  if (data.rows.some((row) => [...row].some((tile) => !allowed.has(tile)))) {
    errors.push("알 수 없는 맵 타일이 있습니다.");
  }
  if (
    [...data.rows[0], ...data.rows[MAP_HEIGHT - 1]].includes(".") ||
    data.rows.slice(1, -1).some((row) => row[0] === "." || row.at(-1) === ".")
  ) {
    errors.push("맵 바깥 테두리는 조리대나 설비로 막아야 합니다.");
  }
  const instances = stationInstancesForMap(data);
  for (const type of allStations) {
    if (!instances.some((station) => station.type === type)) {
      errors.push(`${stationLabels[type]}: 한 대 이상 있어야 합니다.`);
    }
  }
  for (const station of instances) {
    const need = tilesFor(station.type);
    if (station.tiles.length !== need) {
      errors.push(
        `${stationLabels[station.type]}: ${need}칸이어야 하는데 ${station.tiles.length}칸입니다.`,
      );
      continue;
    }
    // 여러 칸짜리는 가로나 세로로 한 줄이어야 한다.
    const sameRow = station.tiles.every((tile) => tile.row === station.tiles[0].row);
    const sameCol = station.tiles.every((tile) => tile.col === station.tiles[0].col);
    if (need > 1 && !sameRow && !sameCol) {
      errors.push(`${stationLabels[station.type]}: 가로나 세로로 이어 놓아야 합니다.`);
    }
    // 어느 방향에서든 쓸 수 있어야 하므로 붙은 바닥이 하나는 있어야 한다.
    const reachable = station.tiles.some((tile) =>
      neighboursOf(tile).some((side) => data.rows[side.row]?.[side.col] === "."),
    );
    if (!reachable) {
      errors.push(`${stationLabels[station.type]}: 붙어 설 수 있는 바닥이 없습니다.`);
    }
  }
  const spawns = data.spawnTiles;
  if (!spawns || typeof spawns !== "object") {
    errors.push("슬라임 위치 정보가 없습니다.");
    return errors;
  }
  const used = new Set<string>();
  for (const element of allElements) {
    const tile = spawns[element];
    if (!tile || !inMap(tile) || data.rows[tile.row]?.[tile.col] !== ".") {
      errors.push(`${slimeTypes[element].name} 위치는 빈 바닥이어야 합니다.`);
      continue;
    }
    if (used.has(tileKeyOf(tile))) {
      errors.push(`${slimeTypes[element].name} 위치가 다른 슬라임과 겹칩니다.`);
    }
    used.add(tileKeyOf(tile));
  }
  return errors;
}

const mapData = kitchenMap as unknown as KitchenMapData;
const mapErrors = validateKitchenMap(mapData);
if (mapErrors.length) throw new Error(mapErrors.join(" "));

export const KITCHEN_ROWS = mapData.rows;
export const stationInstances = stationInstancesForMap(mapData);
export const stationsById = Object.fromEntries(
  stationInstances.map((station) => [station.id, station]),
) as Record<StationInstanceId, StationInstance>;
export const stationInstancesByType = Object.fromEntries(
  allStations.map((type) => [type, stationInstances.filter((station) => station.type === type)]),
) as Record<StationId, StationInstance[]>;
export const stationTiles = Object.fromEntries(
  stationInstances.map((station) => [station.id, station.tiles]),
) as Record<StationInstanceId, TilePosition[]>;
export const spawnTiles = { ...mapData.spawnTiles };

// 슬라임 자리는 맵에서 속성별로 직접 찍는다. 같은 속성을 여러 마리
// 데려오면 2호부터는 그 자리에서 가까운 빈 바닥으로 밀려난다.
export function spawnTilesFor(squad: SlimeTypeId[]): TilePosition[] {
  const taken = new Set<string>();
  const tiles: TilePosition[] = [];
  for (const typeId of squad) {
    const home = spawnTiles[typeId];
    const spot = nearestFreeFloor(home, taken);
    if (!spot) break;
    taken.add(tileKeyOf(spot));
    tiles.push(spot);
  }
  return tiles;
}

// 시작 칸이 이미 찼으면 위·왼쪽·오른쪽·아래 고정 순서로 퍼져 빈 바닥을 찾는다.
function nearestFreeFloor(from: TilePosition, taken: Set<string>) {
  const seen = new Set([tileKeyOf(from)]);
  const queue = [from];
  while (queue.length > 0) {
    const tile = queue.shift()!;
    if (!isWalkable(tile)) continue;
    if (!taken.has(tileKeyOf(tile))) return tile;
    for (const next of neighboursOf(tile)) {
      const key = tileKeyOf(next);
      if (seen.has(key) || !inMap(next)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return null;
}

// 지금 맵에서 이 인원을 세울 수 있는지.
export const canPlaceSquad = (squad: SlimeTypeId[]) =>
  spawnTilesFor(squad).length >= squad.length;

export const tileCenter = ({ col, row }: TilePosition) => ({
  x: col * TILE_SIZE + TILE_SIZE / 2,
  y: row * TILE_SIZE + TILE_SIZE / 2,
});

export const pixelToTile = (x: number, y: number): TilePosition => ({
  col: Math.floor(x / TILE_SIZE),
  row: Math.floor(y / TILE_SIZE),
});

export function isWalkable({ col, row }: TilePosition) {
  return KITCHEN_ROWS[row]?.[col] === ".";
}
