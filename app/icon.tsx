import { ImageResponse } from 'next/og';

export const size = {
  width: 512,
  height: 512,
};

export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#09090b',
        border: '12px solid #d4b88c',
        color: '#f5f0e8',
        fontSize: 220,
        fontFamily: 'serif',
        letterSpacing: '0.08em',
      }}
    >
      V
    </div>,
    { ...size },
  );
}
