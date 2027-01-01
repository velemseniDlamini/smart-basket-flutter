import { Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { StoreId } from '../lib/data.ts';

export function StoreLogo({ id }: { id: StoreId }) {
  if (id === 'shoprite') {
    return (
      <View style={{ alignItems: 'center', width: 76 }}>
        <View
          style={{
            width: 54,
            height: 48,
            borderRadius: 14,
            backgroundColor: '#D20A0A',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            allowFontScaling={false}
            style={{ color: '#fff', fontFamily: 'Georgia', fontSize: 38, lineHeight: 46, fontWeight: '900' }}
          >
            S
          </Text>
        </View>
        <Text
          allowFontScaling={false}
          style={{ color: '#D20A0A', fontFamily: 'Georgia', fontSize: 12, fontWeight: '900', marginTop: 3 }}
        >
          SHOPRITE
        </Text>
      </View>
    );
  }
  return (
    <View style={{ alignItems: 'center', width: 76 }}>
      <Svg width={50} height={50} viewBox="0 0 52 52">
        <Circle cx={26} cy={26} r={24} stroke="#00843D" strokeWidth={4} fill="none" />
        <Path d="M26 9L11.7 32H22.1L22.4 43H29.6L29.9 32H40.3Z" fill="#00843D" />
      </Svg>
      <View style={{ backgroundColor: '#D71920', width: 66, alignItems: 'center', marginTop: 3 }}>
        <Text
          allowFontScaling={false}
          style={{ color: '#fff', fontSize: 12, lineHeight: 17, fontWeight: '900', letterSpacing: 1.5 }}
        >
          SPAR
        </Text>
      </View>
    </View>
  );
}
