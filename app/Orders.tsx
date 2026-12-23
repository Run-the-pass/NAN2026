import { useState } from "react";
import {
  activeOrders,
  itemLabel,
  servedBare,
  slimeTypes,
  stationLabels,
  upcomingOrders,
  type GameState,
  type ItemId,
  type Order,
  type SlimeTypeId,
} from "../game/core";
import { foodArt, stepsFor } from "./kitchen-view";

// 지도 위 설비가 일손을 기다릴 때 뜨는 표시와 같은 그림이다.
export const elementArt: Record<SlimeTypeId, string> = {
  water: "/ui/water.png", fire: "/ui/flame.png", lightning: "/ui/energy.png", earth: "/ui/leaf.png",
};

// 접시에 담긴 음식. 스무디처럼 그릇 없이 내는 것은 그대로 보여 준다.
export function Dish({ item, bare = servedBare(item) }: { item: ItemId; bare?: boolean }) {
  return (
    <span className="dish" data-bare={bare ? "" : undefined} aria-hidden>
      {!bare && <img src="/food/plate.png" alt="" />}
      <img src={foodArt(item)} alt="" />
    </span>
  );
}

// 주문표. 누르면 만드는 순서를 크게 풀어 쓴 창이 뜬다. 바깥을 누르면 닫히는 것까지
// 브라우저의 popover가 맡는다.
function Ticket({ order, next = false, done = false }: { order: Order; next?: boolean; done?: boolean }) {
  const name = itemLabel(order.foodId);
  const steps = stepsFor(order.foodId);
  const id = `recipe-${order.id}`;
  return (
    <>
      <button
        type="button"
        className={next ? "ticket ticket-next" : "ticket"}
        data-done={done ? "" : undefined}
        popoverTarget={id}
        aria-label={`${next ? "다음 주문" : "주문"} ${name}, 만드는 법 보기`}
      >
        {/* 다음 주문은 무엇이 올지만 알린다. 만드는 법까지 늘어놓으면 지금 것과 헷갈린다. */}
        {next && <small>다음</small>}
        <span className="ticket-dish">
          <Dish item={order.foodId} />
          {!next && name}
        </span>
        {!next && (
          <span className="ticket-steps">
            {steps.map(({ items, station, workers }) => (
              <span className="ticket-step" key={items.join() + station}>
                <span className="ticket-items">{items.map((item) => <img key={item} src={foodArt(item)} alt="" />)}</span>
                <span className="ticket-station">{stationLabels[station]}</span>
                <span className="ticket-workers">{workers.map((typeId) => <img key={typeId} src={elementArt[typeId]} alt="" />)}</span>
              </span>
            ))}
          </span>
        )}
      </button>
      <div className="recipe" id={id} popover="auto" aria-label={`${name} 만드는 법`}>
        <div className="window">
          <h2><Dish item={order.foodId} />{name}</h2>
          <ol>
            {steps.map(({ items, station, workers }) => (
              <li key={items.join() + station}>
                {items.map((item) => <img key={item} src={foodArt(item)} alt="" />)}
                <span>{items.map(itemLabel).join(" + ")}</span>
                <i aria-hidden>→</i>
                <b>{stationLabels[station]}</b>
                {workers.map((typeId) => <img key={typeId} src={elementArt[typeId]} alt={slimeTypes[typeId].name} />)}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </>
  );
}

export default function Orders({ state }: { state: GameState }) {
  // 방금 낸 주문표는 도장을 찍어 걷어 갈 때까지 둔다. 새 주문표는 그다음에 내려온다.
  const [before, setBefore] = useState(state);
  const [served, setServed] = useState<{ state: GameState; id: string } | null>(null);
  if (state !== before) {
    setBefore(state);
    const now = activeOrders(state).map(({ id }) => id);
    const gone = activeOrders(before).find(({ id }) => !now.includes(id));
    if (gone && state.filled === before.filled + 1) setServed({ state: before, id: gone.id });
    else if (gone) setServed(null);
  }
  const shown = served?.state ?? state;
  return (
    <section
      className="orders"
      data-coach="orders"
      aria-label="진행 중인 주문"
      onAnimationEnd={({ animationName }) => { if (animationName === "ticket-out") setServed(null); }}
    >
      {activeOrders(shown).map((order) => <Ticket key={order.id} order={order} done={order.id === served?.id} />)}
      {upcomingOrders(shown).map((order) => <Ticket key={order.id} order={order} next />)}
    </section>
  );
}
