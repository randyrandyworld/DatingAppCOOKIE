import * as Location from "expo-location";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { blurLocation } from "./privacyLocation";

// 위치를 받아오는 공통 함수.
// - 1km 격자로만 저장하니까 정밀 GPS가 필요 없음 → 정확도 Low + 최근 위치 재사용으로 빠르게
// - 실패하면 이유(reason)를 같이 돌려줘서 화면에서 안내할 수 있게 함
const TIMEOUT_MS = 15000;
const RECENT_MS = 10 * 60 * 1000; // 10분 안에 잡힌 위치면 그대로 사용

export const LOCATION_ERROR_TEXT = {
  services_off: "휴대폰 위치 서비스가 꺼져 있어서 거리를 표시할 수 없어요. 설정에서 위치 서비스를 켜주세요.",
  denied: "위치 권한이 없어서 거리를 표시할 수 없어요. 설정 > 쿠키 > 위치에서 '앱을 사용하는 동안'을 허용해주세요.",
  timeout: "위치를 찾는 데 시간이 오래 걸려서 이번엔 저장하지 못했어요. 앱을 다시 열면 자동으로 다시 시도해요.",
  error: "위치를 가져오지 못했어요. 잠시 후 다시 시도해주세요.",
};

// ask: true면 권한이 없을 때 권한 팝업을 띄움 (프로필 저장 시), false면 조용히 확인만 (앱 열 때)
export async function getBlurredLocation({ ask = false } = {}) {
  try {
    try {
      const on = await Location.hasServicesEnabledAsync();
      if (!on) return { location: null, reason: "services_off" };
    } catch (e) {
      // 웹 등 일부 환경은 이 확인을 지원하지 않음 → 그냥 진행
    }

    let perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== "granted" && ask && perm.canAskAgain !== false) {
      perm = await Location.requestForegroundPermissionsAsync();
    }
    if (perm.status !== "granted") return { location: null, reason: "denied" };

    let pos = null;
    try {
      pos = await Location.getLastKnownPositionAsync({ maxAge: RECENT_MS });
    } catch (e) {
      pos = null; // 웹 등에서 미지원이면 아래에서 새로 받음
    }
    if (!pos) {
      pos = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
        new Promise((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS)),
      ]);
    }
    if (!pos?.coords) return { location: null, reason: "timeout" };

    return { location: blurLocation(pos.coords.latitude, pos.coords.longitude), reason: null };
  } catch (e) {
    return { location: null, reason: "error" };
  }
}

// 로그인할 때마다(또는 필요할 때) 위치를 조용히 최신화한다.
// - 이미 위치 권한을 허용한 사용자에게만 동작 (권한 팝업을 다시 띄우지 않음)
// - 권한이 없거나 위치를 못 받아오면 기존 위치값을 그대로 둠
export async function refreshLocationIfPermitted(uid) {
  if (!uid) return false;
  const { location } = await getBlurredLocation({ ask: false });
  if (!location) return false;
  try {
    await updateDoc(doc(db, "users", uid), { location });
    return true;
  } catch (e) {
    return false;
  }
}