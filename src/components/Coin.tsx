import coinUrl from '../assets/coin.png'

/** The PvpRac coin: pixel art drawn on a 16 x 16 grid, scaled with hard edges so it stays crisp at any size. */
export const Coin = ({ size = 18 }: { size?: number }) => <img className="coin" src={coinUrl} width={size} height={size} alt="" aria-hidden="true" draggable={false} />
