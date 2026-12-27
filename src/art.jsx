import React from "react";
export function Art({ idx }) {
  let color = ["#326df4", "#0cad80", "#f69a16", "#079d75"][idx];
  return (
    <svg
      width="94"
      height="88"
      viewBox="0 0 100 90"
      aria-hidden="true"
      className="art"
      style={{ color }}
    >
      <defs>
        <linearGradient id={"sh" + idx} x2="0.85" y2="1">
          <stop stopColor="currentColor" stopOpacity=".55" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
      </defs>
      <ellipse
        cx="51"
        cy="75"
        rx="38"
        ry="7"
        fill="currentColor"
        opacity=".12"
      />
      <g fill={"url(#sh" + idx + ")"}>
        {idx === 0 ? (
          <>
            <path d="M22 26l8 43 31 9-2-45Z" />
            <path fill="#2059dc" d="M59 33l22-10-5 46-15 9Z" />
            <path fill="#699bff" d="M17 20L42 9l43 9-24 12Z" />
            <path d="M36 15l10-5 14 3v7l-5-1v-3l-9-2-10 5Z" fill="#2059dc" />
            <path fill="#164cc6" d="M17 20v7l44 11 24-12v-8L61 30Z" />
            <path
              d="m34 37 3 25m9-22 2 25"
              stroke="#bfd4ff"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx="72" cy="72" r="6" fill="#20386a" />
            <circle cx="32" cy="71" r="5" fill="#20386a" />
          </>
        ) : idx === 1 ? (
          <>
            <path d="M7 31l46-13 17 11-45 15Z" fill="#8ce1c9" />
            <path d="M7 31v27l19 11 44-13V29L26 43Z" />
            <path d="M8 32l18 11v26L8 58Z" fill="#088964" />
            <path
              d="M31 46v16m8-19v16m8-18v16"
              stroke="#047d60"
              strokeWidth="2.4"
            />
            <path
              d="M54 42l17-5 16 8 7 15v11l-21 7-19-10Z"
              fill="#f0fdfa"
              stroke="#90cbbf"
            />
            <path fill="#098964" d="M54 42l18 8 1 28-19-10Z" />
            <path
              d="M74 53l12-4 5 11-17 5ZM59 48l10 5v10l-10-5Z"
              fill="#223e54"
            />
            <path d="M74 69l19-6" stroke="#068b63" strokeWidth="4" />
            {[19, 35, 62, 84].map((x, j) => (
              <g key={x}>
                <ellipse
                  cx={x}
                  cy={[65, 69, 74, 72][j]}
                  rx="6"
                  ry="8"
                  fill="#23354b"
                />
                <circle cx={x} cy={[65, 69, 74, 72][j]} r="3" fill="#adbcc8" />
              </g>
            ))}
          </>
        ) : idx === 2 ? (
          <>
            <path
              d="M44 18q7-12 16 0l31 47q4 10-8 10H22q-12 0-7-10Z"
              fill="#de7a0b"
            />
            <path d="M39 18q7-12 14 0l29 46q6 11-7 11H17q-11 0-6-11Z" />
            <path
              d="M46 34v17m0 11v.5"
              stroke="white"
              strokeWidth="7"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <path d="M46 73C24 69 7 55 8 24c34 3 48 17 38 49Z" fill="#91dfad" />
            <path d="M41 73C26 39 58 21 88 14c4 47-16 60-47 59Z" />
            <path
              d="M34 80Q52 51 76 32M42 69L20 40"
              stroke="#0b885f"
              strokeWidth="3.6"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M81 7v11m-5-5h10M28 8v9m-5-5h10"
              stroke="#5ccb99"
              strokeWidth="3"
            />
          </>
        )}
      </g>
    </svg>
  );
}
