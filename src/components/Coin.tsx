import { useId } from 'react'

/** The PvpRac coin: a clean vector gold coin with a raised rim and a stamped P, sharp at every size. */
export const Coin = ({ size = 18 }: { size?: number }) => {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="coin" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}f`} x1="6" y1="3" x2="26" y2="29" gradientUnits="userSpaceOnUse"><stop stopColor="#ffe9a3" /><stop offset=".5" stopColor="#f2b631" /><stop offset="1" stopColor="#c27d10" /></linearGradient>
        <linearGradient id={`${id}r`} x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse"><stop stopColor="#fff4c6" /><stop offset="1" stopColor="#9a5f08" /></linearGradient>
        <linearGradient id={`${id}p`} x1="0" y1="8" x2="0" y2="24" gradientUnits="userSpaceOnUse"><stop stopColor="#a8650a" /><stop offset="1" stopColor="#7a4506" /></linearGradient>
      </defs>
      <circle cx="16" cy="16" r="14.5" fill={`url(#${id}r)`} />
      <circle cx="16" cy="16" r="12.2" fill={`url(#${id}f)`} />
      <circle cx="16" cy="16" r="10.2" fill="none" stroke="#fff3c0" strokeOpacity=".55" strokeWidth="1" />
      <path d="M12.2 8.6h5.1a4.4 4.4 0 0 1 0 8.8h-2.4v5h-2.7zm2.7 2.5v3.8h2.2a1.9 1.9 0 0 0 0-3.8z" fill={`url(#${id}p)`} fillRule="evenodd" />
      <path d="M7.5 11.2a9.6 9.6 0 0 1 8-5.4" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
