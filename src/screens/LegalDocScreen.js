import React, { useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, FONTS } from "../theme";
import { LEGAL_DOCS } from "../legal/documents";

// 약관 전문 화면. route.params.doc = "terms" | "privacy" | "location"
// 위쪽 탭으로 세 문서를 오갈 수 있고, '목차'에서 조항을 누르면 그 위치로 이동한다.
const TABS = [
  { key: "terms", label: "이용약관" },
  { key: "privacy", label: "개인정보처리방침" },
  { key: "location", label: "위치기반서비스" },
];

// "제3조(약관의 명시)" → ["제3조", "(약관의 명시)"]
const splitArticle = (t) => {
  const m = t.match(/^(제\d+조(?:의\d+)?)(.*)$/);
  return m ? [m[1], m[2]] : [t, ""];
};

function Table({ rows }) {
  const cols = rows[0]?.length || 1;
  const colWidth = cols >= 5 ? 130 : cols === 4 ? 120 : cols === 3 ? 150 : 170;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableWrap}>
      <View>
        {rows.map((r, ri) => (
          <View key={ri} style={[styles.tr, ri === 0 && styles.thRow]}>
            {r.map((c, ci) => (
              <Text
                key={ci}
                style={[styles.td, { width: colWidth }, ri === 0 && styles.th]}
              >
                {c}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Block({ b }) {
  switch (b.t) {
    case "chapter":
      return (
        <View style={styles.chapterRow}>
          <View style={styles.chapterLine} />
          <Text style={styles.chapter}>{b.text}</Text>
          <View style={styles.chapterLine} />
        </View>
      );
    case "section":
      return <Text style={styles.section}>{b.text}</Text>;
    case "article": {
      const [no, rest] = splitArticle(b.text);
      return (
        <Text style={styles.article}>
          <Text style={styles.articleNo}>{no}</Text>
          {rest}
        </Text>
      );
    }
    case "hang":
    case "ho0":
    case "ho":
    case "mok": {
      const indent = { hang: 0, ho0: 0, ho: 22, mok: 26 }[b.t];
      return (
        <View style={[styles.item, { paddingLeft: indent }]}>
          <Text style={[styles.itemNo, b.t === "hang" && styles.hangNo]}>{b.n}</Text>
          <Text style={styles.itemText}>{b.text}</Text>
        </View>
      );
    }
    case "table":
      return <Table rows={b.rows} />;
    default:
      return <Text style={[styles.body, b.bold && styles.bodyBold]}>{b.text}</Text>;
  }
}

export default function LegalDocScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const [docKey, setDocKey] = useState(route?.params?.doc || "terms");
  const [tocOpen, setTocOpen] = useState(false);
  const scrollRef = useRef(null);
  const positions = useRef({});

  const doc = LEGAL_DOCS[docKey] || LEGAL_DOCS.terms;
  const articles = useMemo(
    () => doc.blocks.map((b, i) => ({ ...b, i })).filter((b) => b.t === "article"),
    [doc]
  );

  const switchDoc = (key) => {
    if (key === docKey) return;
    positions.current = {};
    setTocOpen(false);
    setDocKey(key);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const jumpTo = (i) => {
    const y = positions.current[i];
    if (y == null) return;
    setTocOpen(false);
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          약관 및 정책
        </Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            onPress={() => switchDoc(t.key)}
            style={[styles.tab, docKey === t.key && styles.tabActive]}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, docKey === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 48 }]}
      >
        <Text style={styles.title}>{doc.title}</Text>
        <View style={styles.metaRow}>
          <View style={styles.chip}>
            <Ionicons name="calendar-outline" size={13} color={COLORS.primary} />
            <Text style={styles.chipText}>{doc.effective} 시행</Text>
          </View>
          <View style={styles.chip}>
            <Ionicons name="document-text-outline" size={13} color={COLORS.primary} />
            <Text style={styles.chipText}>전체 {articles.length}개 조항</Text>
          </View>
        </View>

        <View style={styles.tocCard}>
          <TouchableOpacity style={styles.tocHead} onPress={() => setTocOpen((v) => !v)} activeOpacity={0.8}>
            <Text style={styles.tocTitle}>목차</Text>
            <Ionicons name={tocOpen ? "chevron-up" : "chevron-down"} size={18} color={COLORS.textLight} />
          </TouchableOpacity>
          {tocOpen &&
            articles.map((a) => {
              const [no, rest] = splitArticle(a.text);
              return (
                <TouchableOpacity key={a.i} style={styles.tocItem} onPress={() => jumpTo(a.i)}>
                  <Text style={styles.tocNo}>{no}</Text>
                  <Text style={styles.tocText} numberOfLines={1}>
                    {rest.replace(/^\(|\)$/g, "")}
                  </Text>
                </TouchableOpacity>
              );
            })}
        </View>

        {doc.blocks.map((b, i) => (
          <View
            key={`${docKey}-${i}`}
            onLayout={b.t === "article" ? (e) => (positions.current[i] = e.nativeEvent.layout.y) : undefined}
          >
            <Block b={b} />
          </View>
        ))}

        <Text style={styles.footer}>문의 kwac1014@icloud.com</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
  },
  backBtn: { width: 40, alignItems: "center" },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.text },
  tabs: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginBottom: 4,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 4,
  },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: "center" },
  tabActive: {
    backgroundColor: COLORS.card,
    shadowColor: "#4A2C17",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  tabText: { fontFamily: FONTS.bold, fontSize: 12.5, color: COLORS.textLight },
  tabTextActive: { color: COLORS.primary },
  content: { paddingHorizontal: 20, paddingTop: 18 },
  title: { fontFamily: FONTS.heading, fontSize: 23, color: COLORS.text, lineHeight: 32 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10, marginBottom: 16 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  chipText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.primaryDark },
  tocCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  tocHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14 },
  tocTitle: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.text },
  tocItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 10,
  },
  tocNo: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.primary, width: 62 },
  tocText: { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: COLORS.text },
  chapterRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 30, marginBottom: 4 },
  chapterLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
  chapter: { fontFamily: FONTS.heading, fontSize: 14, color: COLORS.primaryDark, letterSpacing: 1 },
  section: {
    fontFamily: FONTS.heading,
    fontSize: 17,
    color: COLORS.text,
    marginTop: 28,
    marginBottom: 6,
  },
  article: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.text,
    marginTop: 22,
    marginBottom: 8,
  },
  articleNo: { color: COLORS.primary },
  body: { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 23, color: COLORS.text, marginBottom: 6 },
  bodyBold: { fontFamily: FONTS.bold },
  item: { flexDirection: "row", marginBottom: 6 },
  itemNo: { width: 22, fontFamily: FONTS.bold, fontSize: 14, lineHeight: 23, color: COLORS.textLight },
  hangNo: { color: COLORS.primaryDark },
  itemText: { flex: 1, fontFamily: FONTS.regular, fontSize: 14, lineHeight: 23, color: COLORS.text },
  tableWrap: {
    marginTop: 6,
    marginBottom: 12,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.primaryDark,
  },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: COLORS.border },
  thRow: { backgroundColor: COLORS.surface },
  td: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.text,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  th: { fontFamily: FONTS.bold, color: COLORS.primaryDark },
  footer: {
    marginTop: 36,
    textAlign: "center",
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textLight,
  },
});