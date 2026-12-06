import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { FONTS } from "../theme";
import { MIN_AGE } from "../legal/legalConfig";

// 가입 화면의 약관 동의 체크 목록 (그라데이션 배경 위에 올라가는 흰 글씨 버전)
// value: { age, terms, privacy, location } 각각 true/false
// 위치기반서비스는 [선택] — 약관(위치기반서비스 이용약관 제6조)과 같게, 동의 안 해도 가입 가능
const ITEMS = [
  { key: "age", label: `만 ${MIN_AGE}세 이상입니다`, required: true },
  { key: "terms", label: "서비스 이용약관 동의", link: "terms", required: true },
  { key: "privacy", label: "개인정보 수집·이용 안내 확인", link: "privacy", required: true },
  {
    key: "location",
    label: "위치기반서비스 이용약관 동의",
    link: "location",
    required: false,
    note: "동의하지 않으면 거리 표시·거리 기반 추천만 빠지고 나머지는 그대로 쓸 수 있어요.",
  },
];

export const EMPTY_CONSENT = { age: false, terms: false, privacy: false, location: false };
export const allRequiredChecked = (v) => ITEMS.filter((i) => i.required).every((i) => v[i.key]);
const allItemsChecked = (v) => ITEMS.every((i) => v[i.key]);


export default function ConsentChecklist({ value, onChange }) {
  const navigation = useNavigation();
  // '보기'를 누르면 앱 안의 약관 화면으로 이동 (해당 문서 탭이 열린 상태로)
  const openLink = (docKey) => navigation.navigate("LegalDoc", { doc: docKey });
  const allChecked = allItemsChecked(value);
  const toggleAll = () => {
    const next = !allChecked;
    onChange({ age: next, terms: next, privacy: next, location: next });
  };

  return (
    <View style={styles.box}>
      <TouchableOpacity style={styles.row} onPress={toggleAll} activeOpacity={0.8}>
        <Ionicons
          name={allChecked ? "checkbox" : "square-outline"}
          size={22}
          color="#fff"
        />
        <Text style={styles.allText}>전체 동의</Text>
      </TouchableOpacity>
      <View style={styles.divider} />
      {ITEMS.map((item) => (
        <View key={item.key}>
        <View style={styles.row}>
          <TouchableOpacity
            style={styles.rowMain}
            onPress={() => onChange({ ...value, [item.key]: !value[item.key] })}
            activeOpacity={0.8}
          >
            <Ionicons
              name={value[item.key] ? "checkbox" : "square-outline"}
              size={20}
              color="#fff"
            />
            <Text style={styles.text}>
              <Text style={styles.required}>{item.required ? "[필수] " : "[선택] "}</Text>
              {item.label}
            </Text>
          </TouchableOpacity>
          {item.link && (
            <TouchableOpacity onPress={() => openLink(item.link)} hitSlop={8}>
              <Text style={styles.viewLink}>보기</Text>
            </TouchableOpacity>
          )}
        </View>
        {!!item.note && <Text style={styles.note}>{item.note}</Text>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 6, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 7, gap: 10 },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  allText: { color: "#fff", fontSize: 16, fontFamily: FONTS.heading },
  text: { flex: 1, color: "#fff", fontSize: 14, fontFamily: FONTS.regular },
  required: { fontFamily: FONTS.bold },
  viewLink: { color: "#fff", fontSize: 13, fontFamily: FONTS.bold, textDecorationLine: "underline" },
  note: { color: "rgba(255,255,255,0.85)", fontSize: 12, fontFamily: FONTS.regular, marginLeft: 30, marginTop: -4, marginBottom: 4 },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.35)", marginVertical: 4 },
});