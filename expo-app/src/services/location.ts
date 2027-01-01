import * as Location from 'expo-location';

export type LocationState = {
  status: 'unknown' | 'granted' | 'denied' | 'off';
  label?: string;
};

/** Resolves the current area. Only asks for permission when `prompt` is true. */
export async function locate(prompt: boolean): Promise<LocationState> {
  try {
    if (!(await Location.hasServicesEnabledAsync())) return { status: prompt ? 'off' : 'unknown' };
    const permission = prompt
      ? await Location.requestForegroundPermissionsAsync()
      : await Location.getForegroundPermissionsAsync();
    if (!permission.granted) return { status: prompt ? 'denied' : 'unknown' };
  } catch {
    return { status: 'unknown' };
  }

  try {
    const position =
      (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    const { latitude, longitude } = position.coords;
    const coordinates = `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;
    try {
      const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
      const parts = [place?.district, place?.city].filter(Boolean);
      return { status: 'granted', label: [...new Set(parts)].join(', ') || coordinates };
    } catch {
      return { status: 'granted', label: coordinates };
    }
  } catch {
    return { status: 'granted' };
  }
}
