import {
  actionCost,
  allRecipes,
  carriedLabel,
  currentStage,
  dishConfig,
  ENDLESS_ORDER_TURN_BONUS,
  incineratorConfig,
  isBoxStation,
  isDish,
  itemLabel,
  maxActionPoints,
  slimeTypes,
  stationLabels,
  stationType,
  type ActorState,
  type GameState,
  type SlimeTypeId,
  type StationId,
  type StationInstanceId,
} from "../game/core";
import type { Inspected } from "./KitchenScene";
import { foodArt, heldAt, jobsOf, stationArt, stockAt, workersFor } from "./kitchen-view";
import { Dish, elementArt } from "./Orders";
import SlimeSprite from "./SlimeSprite";
import { activeActorIds, onTutorialStage } from "./tutorial";

export function Energy({ actor }: { actor: Pick<ActorState, "typeId" | "actionPoints"> }) {
  const max = maxActionPoints(actor.typeId);
  return (
    <span className="energy" role="img" aria-label={`남은 행동력 ${actor.actionPoints} / ${max}`}>
      {Array.from({ length: max }, (_, at) => (
        <img key={at} src={at < actor.actionPoints ? "/ui/energy.png" : "/ui/energy-off.png"} alt="" />
      ))}
    </span>
  );
}

// 설비마다 꼭 알아야 할 것만. 누가 쓰는지와 무엇이 되는지는 규칙에서 바로 뽑는다.
const twice = (cost: number) => (cost > 1 ? ` ${cost}번 해야 끝나요.` : "");
const cooktop = `재료를 올리고 담당 슬라임이 누르면 완성.${twice(actionCost.chop)} 깨끗한 그릇을 들고 누르면 바로 담겨요.`;
const guides: Partial<Record<StationId, string>> = {
  stove: cooktop,
  oven: cooktop,
  fryer: cooktop,
  blender: "과일 → 물 → 전기 순서예요. 한 번 넣은 과일은 뺄 수 없어요. 스무디는 그릇 없이 나가요.",
  submission: "주문에 있는 음식만 낼 수 있어요. 그릇은 더러워져 바로 반납대로 돌아와요.",
  trash: `최대 ${incineratorConfig.capacity}개까지 버려요. 그릇은 버릴 수 없어요.`,
  "dish-rack": `그릇은 모두 ${dishConfig.initialCount}개뿐이에요. 떨어지면 씻어서 다시 써요.`,
  "dish-return": "더러운 그릇을 집어 세척대로 가져가세요.",
  washer: `더러운 그릇을 누구나 넣고, 담당 슬라임이 씻어요.${twice(actionCost.wash)}`,
  table: "물건 하나를 잠깐 올려 두고 다른 슬라임에게 넘겨요. 썬 재료 둘을 합치는 곳이기도 해요.",
};

const Worker = ({ typeId }: { typeId: SlimeTypeId }) => (
  <span className="chip"><img src={elementArt[typeId]} alt="" />{slimeTypes[typeId].name}</span>
);

function SlimeInfo({ actor }: { actor: ActorState }) {
  const type = slimeTypes[actor.typeId];
  return (
    <>
      <div className="info-who">
        <SlimeSprite who={actor.typeId} mood={actor.actionPoints ? "idle" : "tired"} />
        <div><h2>{actor.name}</h2><Energy actor={actor} /></div>
      </div>
      <p>{type.trait}</p>
      <h3>맡은 일</h3>
      <ul className="info-list">
        {type.traits.map(({ id, name, detail }) => <li key={id}><b>{name}</b>{detail}</li>)}
      </ul>
      <h3>쓰는 설비</h3>
      <div className="chips">
        {jobsOf(actor.typeId).map((id) => <span className="chip chip-tall" key={id}><img src={stationArt(id)} alt="" />{stationLabels[id]}</span>)}
      </div>
    </>
  );
}

function StationInfo({ state, id }: { state: GameState; id: StationInstanceId }) {
  const type = stationType(id);
  const workers = workersFor(type);
  const recipes = allRecipes.filter(({ station }) => station === type);
  const held = heldAt(state, id);
  const stock = stockAt(state, id);
  return (
    <>
      <img className="info-station" src={stationArt(type)} alt="" />
      <h2>{stationLabels[type]}</h2>
      {stock && <p className="info-count">{stock.label} <b>{stock.have}</b> / {stock.max}</p>}
      {held && (
        <p className="info-count">
          {isDish(held) ? held.content ? <Dish item={held.content} bare={false} /> : null : <img src={foodArt(held)} alt="" />}
          {carriedLabel(held)}
        </p>
      )}
      <h3>담당</h3>
      <div className="chips">
        {workers.length ? workers.map((typeId) => <Worker key={typeId} typeId={typeId} />) : <span className="chip">누구나</span>}
      </div>
      <p>{isBoxStation(type) ? "빈손이나 깨끗한 그릇으로 꺼내요. 떨어지지 않아요." : guides[type]}</p>
      {recipes.length > 0 && (
        <ul className="info-recipes">
          {recipes.map(({ foodId, ingredients }) => (
            <li key={foodId} aria-label={`${ingredients.map(({ itemId }) => itemLabel(itemId)).join(" + ")}로 ${itemLabel(foodId)}`}>
              {ingredients.map(({ itemId }) => <img key={itemId} src={foodArt(itemId)} alt="" />)}
              <i aria-hidden>→</i>
              <img src={foodArt(foodId)} alt="" />
              <span>{itemLabel(foodId)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// 아무것도 고르지 않았을 때. 오늘 목표와 누가 무엇을 맡는지 한눈에 본다.
function Overview({ state }: { state: GameState }) {
  const { stars } = currentStage(state);
  return (
    <>
      <h2>오늘의 목표</h2>
      {state.mode === "endless" ? (
        <p>주문을 낼 때마다 {ENDLESS_ORDER_TURN_BONUS}턴이 늘어나요. 몇 접시까지 낼 수 있을까요?</p>
      ) : onTutorialStage(state) ? (
        <p>첫 주문을 손님에게 내면 끝나요.</p>
      ) : (
        <ul className="goals">
          {stars.map((need, index) => (
            <li key={need} data-done={state.filled >= need ? "" : undefined} aria-label={`별 ${index + 1}개: 주문 ${need}건`}>
              <span aria-hidden>{stars.map((_, at) => <img key={at} src={at <= index ? "/ui/star-on.png" : "/ui/star-off.png"} alt="" />)}</span>
              주문 {need}건
            </li>
          ))}
        </ul>
      )}
      <h3>누가 무엇을 맡나요</h3>
      <ul className="squad">
        {activeActorIds(state).map((id) => {
          const { typeId, name } = state.actors[id]!;
          return (
            <li key={id}>
              <SlimeSprite who={typeId} />
              <span><b>{name} <img src={elementArt[typeId]} alt="" /></b>{jobsOf(typeId).map((job) => stationLabels[job]).join(" · ")}</span>
            </li>
          );
        })}
      </ul>
      <p className="info-hint">슬라임이나 설비를 누르면 자세히 볼 수 있어요.</p>
    </>
  );
}

export default function Inspector({ state, target }: { state: GameState; target: Inspected | null }) {
  const actor = target?.kind === "actor" ? state.actors[target.id] : null;
  return (
    <aside className="info" aria-label={target ? "선택 정보" : "오늘의 목표"}>
      {actor ? <SlimeInfo actor={actor} />
        : target?.kind === "station" ? <StationInfo state={state} id={target.id} />
        : <Overview state={state} />}
    </aside>
  );
}
