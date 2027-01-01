import Svg, { Rect } from 'react-native-svg';
import { code128Bars } from '../lib/barcode.ts';

export function Barcode({ value, height }: { value: string; height: number }) {
  const { bars, width } = code128Bars(value);
  return (
    <Svg
      width="100%"
      height={height}
      viewBox={`0 0 ${width} 10`}
      preserveAspectRatio="none"
      accessibilityLabel={`Barcode for card number ${value}`}
    >
      {bars.map((bar) => (
        <Rect key={bar.x} x={bar.x} y={0} width={bar.width} height={10} fill="#000" />
      ))}
    </Svg>
  );
}
