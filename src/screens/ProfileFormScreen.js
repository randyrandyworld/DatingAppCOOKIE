import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File, UploadTask, UploadType } from "expo-file-system";
import { Ionicons } from "@expo/vector-icons";
import { deleteField, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../context/AuthContext";
import { SIGNUP_BONUS_COOKIES } from "../utils/cookies";
import cloudinaryConfig from "../cloudinaryConfig";
import { calcKoreanAge } from "../utils/matching";
import { COLORS, FONTS } from "../theme";
import {
  getBlurredLocation,
  hasLocationConsent,
  LOCATION_ERROR_TEXT,
  logLocationUse,
} from "../utils/locationRefresh";
import { BUSINESS_INFO } from "../legal/businessInfo";
import { MIN_AGE, CONSENT_VERSION } from "../legal/legalConfig";
import { loadPendingConsent, clearPendingConsent } from "../utils/consent";
import CookieBalance from "../components/CookieBalance";
import { showActionSheet } from "../components/ActionSheetHost";
import { ensureReferralCode } from "../utils/referral";

const GENDERS = ["남성", "여성"];
const SEEKING = ["남성", "여성"];
const PHOTO_SLOTS = 3;

const REGIONS = ["서울", "경기·인천", "강원", "충청", "전라", "경상", "제주"];
const RELIGIONS = ["무교", "기독교", "천주교", "불교", "기타", "비공개"];
const DRINKING_OPTIONS = [
  "자주 마셔요",
  "가끔 마셔요",
  "특별한 날에만",
  "거의 안 마셔요",
  "안 마셔요",
  "비공개",
];
const SMOKING_OPTIONS = [
  "안 피워요",
  "술자리에서만",
  "액상형 전자담배",
  "궐련형 전자담배",
  "연초",
  "비공개",
];
const INTERESTS = [
  "운동/헬스",
  "러닝/등산",
  "영화/드라마",
  "음악",
  "독서",
  "요리/맛집",
  "여행",
  "게임",
  "사진",
  "반려동물",
  "카페/디저트",
  "와인/술",
  "패션/뷰티",
  "미술/전시",
  "공연/페스티벌",
  "캠핑/아웃도어",
];

function isValidDate(y, m, d) {
  if (!y || !m || !d) return false;
  if (m < 1 || m > 12) return false;
  const daysInMonth = new Date(y, m, 0).getDate();
  if (d < 1 || d > daysInMonth) return false;
  if (y < 1920 || y > new Date().getFullYear()) return false;
  return true;
}

export default function ProfileFormScreen({ mode = "setup", navigation }) {
  const { user, profile, logout, deleteAccount } = useAuth();
  const existing = mode === "edit" ? profile : null;
  const birthLocked = !!existing?.birthDate;
  const heightLocked = !!existing?.height;
  const genderLocked = !!existing?.gender;

  const [existingY, existingM, existingD] = existing?.birthDate
    ? existing.birthDate.split("-")
    : ["", "", ""];

  const [name, setName] = useState(existing?.name || "");
  const [birthYear, setBirthYear] = useState(existingY ? String(Number(existingY)) : "");
  const [birthMonth, setBirthMonth] = useState(existingM ? String(Number(existingM)) : "");
  const [birthDay, setBirthDay] = useState(existingD ? String(Number(existingD)) : "");
  const [gender, setGender] = useState(existing?.gender || "");
  const [seekingGender, setSeekingGender] = useState(existing?.seekingGender || "");
  const [height, setHeight] = useState(existing?.height ? String(existing.height) : "");
  const [job, setJob] = useState(existing?.job || "");
  const [bio, setBio] = useState(existing?.bio || "");
  const [region, setRegion] = useState(existing?.region || "");
  const [religion, setReligion] = useState(existing?.religion || "");
  const [drinking, setDrinking] = useState(existing?.drinking || "");
  const [smoking, setSmoking] = useState(existing?.smoking || "");
  const [interests, setInterests] = useState(existing?.interests || []);
  const [photos, setPhotos] = useState(
    existing?.photos?.length
      ? [...existing.photos, ...Array(PHOTO_SLOTS - existing.photos.length).fill(null)]
      : Array(PHOTO_SLOTS).fill(null)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [locationNotice, setLocationNotice] = useState("");
  // 위치기반서비스 동의 ([선택]) — 수정 화면에서 켜고 끌 수 있음. 끄면 저장된 위치 즉시 삭제
  const [locationConsent, setLocationConsent] = useState(hasLocationConsent(existing));
  // 종교는 민감정보라 다른 정보와 구분해서 별도 동의 (개인정보 보호법 제23조, 처리방침 제5조)
  const [religionConsent, setReligionConsent] = useState(existing?.consents?.religion?.agreed === true);
  const religionNeedsConsent = !!religion && religion !== "비공개";

  // 추천코드가 없는 기존 유저(이 기능 생기기 전에 가입한 사람)는 프로필 화면 들어오면 하나 만들어줌
  useEffect(() => {
    if (mode !== "edit" || !user?.uid) return;
    if (existing && !existing.referralCode) {
      ensureReferralCode(user.uid).catch(() => {});
    }
  }, [mode, user?.uid, existing?.referralCode]);

  const myReferralCode = existing?.referralCode || "";
  const onShareReferral = () => {
    if (!myReferralCode) return;
    Share.share({
      message: `쿠키 데이팅 앱 추천코드: ${myReferralCode}\n이 코드로 가입하면 둘 다 쿠키 30개씩 받아요! 🍪`,
    }).catch(() => {});
  };

  // 회원 탈퇴 — 비밀번호 재확인 모달
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const openDeleteConfirm = () => {
    showActionSheet({
      title: "정말 탈퇴하시겠어요?",
      message: "내 프로필이 삭제되고 되돌릴 수 없어요.",
      buttons: [
        {
          text: "탈퇴하기",
          style: "destructive",
          onPress: () => {
            setDeleteError("");
            setDeletePassword("");
            setDeleteModalOpen(true);
          },
        },
        { text: "취소", style: "cancel" },
      ],
    });
  };

  const onConfirmDelete = async () => {
    if (!deletePassword) {
      setDeleteError("비밀번호를 입력해주세요.");
      return;
    }
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteAccount(deletePassword);
      // 성공하면 로그인 상태가 바뀌면서 자동으로 로그인 화면으로 이동함
    } catch (e) {
      const code = e?.code || "";
      setDeleteError(
        code.includes("wrong-password") || code.includes("invalid-credential")
          ? "비밀번호가 올바르지 않아요."
          : e?.message || "탈퇴에 실패했어요. 다시 시도해주세요."
      );
    } finally {
      setDeleting(false);
    }
  };

  const pickPhoto = async (index) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("사진을 선택하려면 갤러리 접근 권한이 필요해요.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      aspect: [3, 4],
      allowsEditing: true,
    });
    if (result.canceled) return;
    const uri = result.assets[0].uri;
    setPhotos((prev) => {
      const next = [...prev];
      next[index] = uri;
      return next;
    });
  };

  const removePhoto = (index) => {
    setPhotos((prev) => {
      const next = [...prev];
      next[index] = null;
      return next;
    });
  };

  const toggleInterest = (tag) => {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const uploadIfNeeded = async (uri, index) => {
    if (!uri) return null;
    if (uri.startsWith("http")) return uri;

    if (Platform.OS === "web") {
      const formData = new FormData();
      const blob = await (await fetch(uri)).blob();
      formData.append("file", blob);
      formData.append("upload_preset", cloudinaryConfig.uploadPreset);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudinaryConfig.cloudName}/image/upload`,
        { method: "POST", body: formData }
      );
      const data = await res.json();
      if (!data.secure_url) {
        throw new Error(data.error?.message || "사진 업로드에 실패했어요.");
      }
      return data.secure_url;
    }

    const file = new File(uri);
    const task = new UploadTask(
      file,
      `https://api.cloudinary.com/v1_1/${cloudinaryConfig.cloudName}/image/upload`,
      {
        httpMethod: "POST",
        uploadType: UploadType.MULTIPART,
        fieldName: "file",
        mimeType: "image/jpeg",
        parameters: { upload_preset: cloudinaryConfig.uploadPreset },
      }
    );

    const result = await task.uploadAsync();
    let data;
    try {
      data = JSON.parse(result.body);
    } catch (e) {
      throw new Error("사진 업로드에 실패했어요.");
    }
    if (!data.secure_url) {
      throw new Error(data.error?.message || "사진 업로드에 실패했어요.");
    }
    return data.secure_url;
  };

  // 위치는 공통 함수로 받아옴 (권한 팝업 → 최근 위치 재사용 → 저정밀 측정, 실패 이유 안내)
  const getMyLocation = async () => {
    const { location, reason } = await getBlurredLocation({ ask: true });
    setLocationNotice(location ? "" : LOCATION_ERROR_TEXT[reason] || "");
    return location;
  };

  const onSave = async () => {
    setError("");
    setOkMsg("");

    const y = Number(birthYear);
    const m = Number(birthMonth);
    const d = Number(birthDay);
    const heightNum = Number(height);

    if (!name.trim()) { setError("이름을 입력해주세요."); return; }
    if (!isValidDate(y, m, d)) { setError("생년월일을 정확히 입력해주세요."); return; }
    const birthDate = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const ageNum = calcKoreanAge(birthDate);
    if (!gender) { setError("성별을 선택해주세요."); return; }
    if (!seekingGender) { setError("만나고 싶은 성별을 선택해주세요."); return; }
    if (ageNum < MIN_AGE) { setError(`만 ${MIN_AGE}세 이상만 이용할 수 있어요.`); return; }
    if (!heightNum) { setError("키를 입력해주세요."); return; }
    if (!region) { setError("활동 지역을 선택해주세요."); return; }
    if (!religion) { setError("종교를 선택해주세요."); return; }
    if (religionNeedsConsent && !religionConsent) {
      setError("종교를 공개하려면 민감정보 처리에 동의해주세요. 원하지 않으면 '비공개'를 선택하면 돼요.");
      return;
    }
    if (!drinking) { setError("음주 여부를 선택해주세요."); return; }
    if (!smoking) { setError("흡연 여부를 선택해주세요."); return; }
    const chosenPhotos = photos.filter(Boolean);
    if (chosenPhotos.length === 0) { setError("사진을 최소 1장 등록해주세요."); return; }

    setSaving(true);
    try {
      const pendingConsent = mode === "setup" ? await loadPendingConsent(user.uid) : null;
      // 위치는 위치기반서비스에 동의한 경우에만 수집
      const locConsent = mode === "setup" ? pendingConsent?.location === true : locationConsent;
      const location = locConsent ? await getMyLocation() : null;
      if (!locConsent) setLocationNotice("");
      const nowIso = new Date().toISOString();
      const religionRecord = religionNeedsConsent
        ? { agreed: true, at: existing?.consents?.religion?.agreed ? existing.consents.religion.at : nowIso }
        : { agreed: false, at: nowIso };

      const uploadedUrls = await Promise.all(
        photos.map((uri, idx) => uploadIfNeeded(uri, idx))
      );
      const finalPhotos = uploadedUrls.filter(Boolean);

      await setDoc(
        doc(db, "users", user.uid),
        {
          name: name.trim(),
          birthDate,
          age: ageNum,
          gender,
          seekingGender,
          height: heightNum,
          job: job.trim(),
          bio: bio.trim(),
          region,
          religion,
          drinking,
          smoking,
          interests,
          photos: finalPhotos,
          // 동의했으면 새 위치 저장, 동의 안 했거나 철회했으면 저장된 위치 삭제
          ...(location ? { location } : locConsent ? {} : { location: deleteField() }),
          updatedAt: serverTimestamp(),
          // Firestore 규칙상 최초 가입 문서는 cookies가 정확히 30이어야 저장이 허용됨
          ...(mode === "setup"
            ? {
                createdAt: serverTimestamp(),
                cookies: SIGNUP_BONUS_COOKIES,
                // 가입 화면에서 받은 약관·연령 동의 기록 (없으면 현재 버전 기준으로 연령만 기록)
                consents: {
                  ...(pendingConsent || { age: true, version: CONSENT_VERSION, agreedAt: nowIso }),
                  location: locConsent,
                  religion: religionRecord,
                },
              }
            : {
                // 수정 화면: 위치 동의·종교 동의 변경 기록 (setDoc merge라 다른 동의 기록은 그대로 유지)
                consents: {
                  location: locConsent,
                  ...(locConsent !== hasLocationConsent(existing) ? { locationChangedAt: nowIso } : {}),
                  religion: religionRecord,
                },
              }),
        },
        { merge: true }
      );

      if (location) logLocationUse(user.uid, "profile_save");
      if (mode === "setup") clearPendingConsent(user.uid);
      if (mode === "edit") {
        setOkMsg("프로필이 저장됐어요.");
      }
    } catch (e) {
      setError("저장 실패: " + (e?.message || "다시 시도해주세요."));
    } finally {
      setSaving(false);
    }
  };

  const ChipGroup = ({ options, value, onChange }) => (
    <View style={styles.chipWrap}>
      {options.map((opt) => (
        <TouchableOpacity
          key={opt}
          style={[styles.optionChip, value === opt && styles.optionChipActive]}
          onPress={() => onChange(opt)}
        >
          <Text style={[styles.optionChipText, value === opt && styles.optionChipTextActive]}>
            {opt}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const previewAge =
    isValidDate(Number(birthYear), Number(birthMonth), Number(birthDay))
      ? calcKoreanAge(
          `${String(Number(birthYear)).padStart(4, "0")}-${String(Number(birthMonth)).padStart(2, "0")}-${String(Number(birthDay)).padStart(2, "0")}`
        )
      : null;

  return (
    <>
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>
        {mode === "setup" ? "프로필을 만들어주세요" : "내 프로필"}
      </Text>
      <Text style={styles.subtitle}>
        사진 인증 없이 바로 시작할 수 있어요. 나를 잘 보여주는 사진과 소개를 채워보세요.
      </Text>

      {mode === "edit" && <CookieBalance variant="card" />}

      {mode === "edit" && !!myReferralCode && (
        <View style={styles.referralCard}>
          <Text style={styles.referralLabel}>내 추천 코드</Text>
          <View style={styles.referralCodeRow}>
            <Text style={styles.referralCode} selectable>
              {myReferralCode}
            </Text>
            <TouchableOpacity style={styles.referralShareButton} onPress={onShareReferral}>
              <Text style={styles.referralShareButtonText}>공유하기</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.referralHint}>
            친구가 이 코드로 가입하면 둘 다 쿠키 30개씩 받아요
          </Text>
        </View>
      )}

      <Text style={styles.label}>사진 (최소 1장)</Text>
      <View style={styles.photoRow}>
        {photos.map((uri, idx) => (
          <TouchableOpacity
            key={idx}
            style={styles.photoSlot}
            onPress={() => pickPhoto(idx)}
            onLongPress={() => uri && removePhoto(idx)}
          >
            {uri ? (
              <Image source={{ uri }} style={styles.photoImg} />
            ) : (
              <Text style={styles.photoPlus}>+</Text>
            )}
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.hint}>사진을 길게 누르면 삭제돼요</Text>

      <Text style={styles.label}>이름</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="닉네임 또는 이름" />

      <Text style={styles.label}>생년월일</Text>
      {birthLocked ? (
        <View style={styles.lockedRow}>
          <Ionicons name="lock-closed" size={15} color={COLORS.textLight} />
          <Text style={styles.lockedText}>
            {existingY}년 {Number(existingM)}월 {Number(existingD)}일 (만 {existing.age ?? previewAge}세)
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.dateRow}>
            <TextInput
              style={[styles.input, styles.dateInputYear]}
              value={birthYear}
              onChangeText={setBirthYear}
              placeholder="YYYY"
              keyboardType="number-pad"
              maxLength={4}
            />
            <TextInput
              style={[styles.input, styles.dateInputSmall]}
              value={birthMonth}
              onChangeText={setBirthMonth}
              placeholder="MM"
              keyboardType="number-pad"
              maxLength={2}
            />
            <TextInput
              style={[styles.input, styles.dateInputSmall]}
              value={birthDay}
              onChangeText={setBirthDay}
              placeholder="DD"
              keyboardType="number-pad"
              maxLength={2}
            />
          </View>
          {previewAge != null && (
            <Text style={styles.hint}>만 {previewAge}세 — 저장하면 생년월일은 더 이상 바꿀 수 없어요</Text>
          )}
        </>
      )}

      <Text style={styles.label}>내 성별</Text>
      {genderLocked ? (
        <View style={styles.lockedRow}>
          <Ionicons name="lock-closed" size={15} color={COLORS.textLight} />
          <Text style={styles.lockedText}>{existing.gender}</Text>
        </View>
      ) : (
        <View style={styles.genderRow}>
          {GENDERS.map((g) => (
            <TouchableOpacity
              key={g}
              style={[styles.genderChip, gender === g && styles.genderChipActive]}
              onPress={() => setGender(g)}
            >
              <Text style={[styles.genderChipText, gender === g && styles.genderChipTextActive]}>
                {g}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <Text style={styles.label}>만나고 싶은 성별</Text>
      <View style={styles.genderRow}>
        {SEEKING.map((g) => (
          <TouchableOpacity
            key={g}
            style={[styles.genderChip, seekingGender === g && styles.genderChipActive]}
            onPress={() => setSeekingGender(g)}
          >
            <Text style={[styles.genderChipText, seekingGender === g && styles.genderChipTextActive]}>
              {g}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>키 (cm)</Text>
      {heightLocked ? (
        <View style={styles.lockedRow}>
          <Ionicons name="lock-closed" size={15} color={COLORS.textLight} />
          <Text style={styles.lockedText}>{existing.height}cm</Text>
        </View>
      ) : (
        <TextInput
          style={styles.input}
          value={height}
          onChangeText={setHeight}
          placeholder="예: 175"
          keyboardType="number-pad"
        />
      )}

      <Text style={styles.label}>직업</Text>
      <TextInput
        style={styles.input}
        value={job}
        onChangeText={setJob}
        placeholder="예: 우주비행사 😄"
      />

      <Text style={styles.label}>활동 지역</Text>
      <ChipGroup options={REGIONS} value={region} onChange={setRegion} />

      <Text style={styles.label}>종교</Text>
      <ChipGroup options={RELIGIONS} value={religion} onChange={setReligion} />
      {religionNeedsConsent && (
        <TouchableOpacity
          style={styles.consentBox}
          onPress={() => setReligionConsent((v) => !v)}
          activeOpacity={0.8}
        >
          <Ionicons
            name={religionConsent ? "checkbox" : "square-outline"}
            size={20}
            color={religionConsent ? COLORS.primary : COLORS.textLight}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.consentTitle}>[선택] 민감정보(종교) 처리 별도 동의</Text>
            <Text style={styles.consentText}>
              종교는 프로필에 표시하기 위해서만 쓰고, 탈퇴하거나 '비공개'로 바꾸면 바로 삭제돼요.
              동의하지 않으면 '비공개'를 선택하면 되고, 그 밖의 서비스 이용에는 영향이 없어요.
            </Text>
          </View>
        </TouchableOpacity>
      )}

      <Text style={styles.label}>음주</Text>
      <ChipGroup options={DRINKING_OPTIONS} value={drinking} onChange={setDrinking} />

      <Text style={styles.label}>흡연</Text>
      <ChipGroup options={SMOKING_OPTIONS} value={smoking} onChange={setSmoking} />

      <Text style={styles.label}>취미/관심사</Text>
      <View style={styles.chipWrap}>
        {INTERESTS.map((tag) => {
          const active = interests.includes(tag);
          return (
            <TouchableOpacity
              key={tag}
              style={[styles.optionChip, active && styles.optionChipActive]}
              onPress={() => toggleInterest(tag)}
            >
              <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>
                {tag}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>자기소개</Text>
      <TextInput
        style={[styles.input, styles.bioInput]}
        value={bio}
        onChangeText={setBio}
        placeholder="나를 소개해보세요"
        multiline
        maxLength={200}
      />

      {!!error && <Text style={styles.error}>{error}</Text>}
      {!!okMsg && <Text style={styles.ok}>{okMsg}</Text>}
      {!!locationNotice && <Text style={styles.hint}>{locationNotice}</Text>}

      <TouchableOpacity style={styles.saveButton} onPress={onSave} disabled={saving}>
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.saveButtonText}>
            {mode === "setup" ? "시작하기" : "저장하기"}
          </Text>
        )}
      </TouchableOpacity>

      {mode === "edit" && (
        <TouchableOpacity
          style={styles.consentBox}
          onPress={() => setLocationConsent((v) => !v)}
          activeOpacity={0.8}
        >
          <Ionicons
            name={locationConsent ? "checkbox" : "square-outline"}
            size={20}
            color={locationConsent ? COLORS.primary : COLORS.textLight}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.consentTitle}>[선택] 위치기반서비스 이용 동의</Text>
            <Text style={styles.consentText}>
              {locationConsent
                ? "동의 중이에요. 거리 표시·거리 기반 추천에 쓰여요. 체크를 풀고 저장하면 저장된 위치가 바로 삭제돼요."
                : "동의하지 않은 상태라 거리가 표시되지 않아요. 체크하고 저장하면 위치를 받아와요."}
            </Text>
          </View>
        </TouchableOpacity>
      )}

      {mode === "edit" && (
        <View style={styles.legalCard}>
          <Text style={styles.legalCardTitle}>약관 및 정책</Text>
          {[
            { key: "terms", label: "서비스 이용약관" },
            { key: "privacy", label: "개인정보처리방침" },
            { key: "location", label: "위치기반서비스 이용약관" },
          ].map((d) => (
            <TouchableOpacity
              key={d.key}
              style={styles.legalRow}
              onPress={() => navigation?.navigate("LegalDoc", { doc: d.key })}
              activeOpacity={0.7}
            >
              <Text style={styles.legalRowText}>{d.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.textLight} />
            </TouchableOpacity>
          ))}
          {BUSINESS_INFO.some((b) => b.value) && (
            <View style={styles.bizBox}>
              <Text style={styles.legalCardTitle}>사업자 정보</Text>
              {BUSINESS_INFO.filter((b) => b.value).map((b) => (
                <Text key={b.label} style={styles.bizText}>
                  {b.label} : {b.value}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}

      {mode === "edit" && (
        <TouchableOpacity style={styles.logoutButton} onPress={logout}>
          <Text style={styles.logoutButtonText}>로그아웃</Text>
        </TouchableOpacity>
      )}

      {mode === "edit" && (
        <TouchableOpacity style={styles.deleteAccountButton} onPress={openDeleteConfirm}>
          <Text style={styles.deleteAccountButtonText}>회원 탈퇴</Text>
        </TouchableOpacity>
      )}
    </ScrollView>

    <Modal
      visible={deleteModalOpen}
      transparent
      animationType="fade"
      onRequestClose={() => !deleting && setDeleteModalOpen(false)}
    >
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>비밀번호 확인</Text>
          <Text style={styles.modalDesc}>
            탈퇴를 진행하려면 현재 비밀번호를 입력해주세요.
          </Text>
          <TextInput
            style={styles.input}
            value={deletePassword}
            onChangeText={setDeletePassword}
            placeholder="비밀번호"
            placeholderTextColor={COLORS.textLight}
            secureTextEntry
            autoFocus
          />
          {!!deleteError && <Text style={styles.error}>{deleteError}</Text>}

          <TouchableOpacity
            style={styles.deleteConfirmButton}
            onPress={onConfirmDelete}
            disabled={deleting}
          >
            {deleting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.deleteConfirmButtonText}>탈퇴하기</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.modalCancelButton}
            onPress={() => setDeleteModalOpen(false)}
            disabled={deleting}
          >
            <Text style={styles.modalCancelButtonText}>취소</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, paddingBottom: 60, backgroundColor: COLORS.bg },
  title: { fontSize: 24, fontWeight: "800", marginBottom: 6, color: COLORS.text, fontFamily: FONTS.heading },
  subtitle: { color: COLORS.textLight, marginBottom: 24, lineHeight: 20 },
  label: { fontWeight: "700", marginBottom: 8, marginTop: 16, fontSize: 14, color: COLORS.text },
  hint: { color: COLORS.textLight, fontSize: 12, marginTop: 4 },
  photoRow: { flexDirection: "row", gap: 10 },
  photoSlot: {
    width: 96,
    height: 128,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  photoImg: { width: "100%", height: "100%" },
  photoPlus: { fontSize: 28, color: COLORS.accent },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    backgroundColor: COLORS.card,
    color: COLORS.text,
  },
  bioInput: { minHeight: 90, textAlignVertical: "top" },
  dateRow: { flexDirection: "row", gap: 10 },
  dateInputYear: { flex: 1.3, textAlign: "center" },
  dateInputSmall: { flex: 1, textAlign: "center" },
  lockedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  lockedText: { fontSize: 15, color: COLORS.text, fontWeight: "600" },
  genderRow: { flexDirection: "row", gap: 10 },
  genderChip: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  genderChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  genderChipText: { color: COLORS.textLight, fontWeight: "600" },
  genderChipTextActive: { color: "#fff" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  optionChip: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  optionChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  optionChipText: { color: COLORS.textLight, fontWeight: "600", fontSize: 13 },
  optionChipTextActive: { color: "#fff" },
  error: { color: COLORS.danger, marginTop: 16, fontSize: 14, textAlign: "center" },
  ok: { color: "#1a8f3c", marginTop: 16, fontSize: 14, textAlign: "center" },
  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 20,
  },
  saveButtonText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  logoutButton: { alignItems: "center", marginTop: 20 },
  legalCard: {
    marginTop: 28,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  legalCardTitle: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.textLight, marginBottom: 4 },
  legalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  consentBox: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  consentTitle: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.text, marginBottom: 3 },
  consentText: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 18, color: COLORS.textLight },
  bizBox: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  bizText: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 19, color: COLORS.textLight },
  legalRowText: { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.text },
  logoutButtonText: { color: COLORS.textLight },
  deleteAccountButton: { alignItems: "center", marginTop: 14 },
  deleteAccountButtonText: { color: COLORS.danger, fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20,10,5,0.55)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  modalCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 24,
  },
  modalTitle: { fontSize: 18, fontFamily: FONTS.heading, color: COLORS.text, marginBottom: 8 },
  modalDesc: { fontSize: 13, color: COLORS.textLight, lineHeight: 19, marginBottom: 16 },
  deleteConfirmButton: {
    backgroundColor: COLORS.danger,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 16,
  },
  deleteConfirmButtonText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  modalCancelButton: { alignItems: "center", marginTop: 14 },
  modalCancelButtonText: { color: COLORS.textLight, fontSize: 14 },
  referralCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  referralLabel: { fontSize: 13, fontFamily: FONTS.bold, color: COLORS.textLight },
  referralCodeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  referralCode: {
    fontSize: 24,
    fontFamily: FONTS.heading,
    color: COLORS.text,
    letterSpacing: 2,
  },
  referralShareButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  referralShareButtonText: { color: "#fff", fontSize: 13, fontFamily: FONTS.bold },
  referralHint: { fontSize: 12, color: COLORS.textLight, marginTop: 8 },
});