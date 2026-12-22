// Fictional courses and materials for the e-class demo, with the small bits of state it needs.

export interface Course {
    id: string;
    name: string;
}

export interface Deadline {
    courseId: string;
    task: string;
    /** Fixed wording, so the page never looks out of date. */
    remaining: string;
    urgent: boolean;
}

export interface Slot {
    day: Day;
    period: number;
    courseId: string;
}

export interface Material {
    id: string;
    title: string;
    type: "資料" | "動画" | "テスト";
    isNew?: boolean;
}

export interface Section {
    id: string;
    title: string;
    materials: Material[];
}

export type Day = "月" | "火" | "水" | "木" | "金" | "土";

export const COURSES: readonly Course[] = [
    { id: "stats", name: "統計学の基礎" },
    { id: "english", name: "英語リーディング" },
    { id: "economics", name: "経済学入門" },
    { id: "sociology", name: "社会学概論" },
    { id: "programming", name: "プログラミング演習" },
    { id: "philosophy", name: "哲学入門" },
    { id: "environment", name: "環境と科学" },
    { id: "history", name: "日本の歴史" },
];

export const DEADLINES: readonly Deadline[] = [
    { courseId: "stats", task: "第10回 確認テスト", remaining: "あと9時間", urgent: true },
    { courseId: "programming", task: "課題5 レポート提出", remaining: "あと1日9時間", urgent: false },
    { courseId: "environment", task: "期末レポート", remaining: "あと3日9時間", urgent: false },
];

export const INITIAL_PINS: readonly string[] = ["english", "stats"];

export const TIMETABLE: readonly Slot[] = [
    { day: "火", period: 1, courseId: "english" },
    { day: "金", period: 1, courseId: "economics" },
    { day: "月", period: 2, courseId: "stats" },
    { day: "木", period: 2, courseId: "sociology" },
    { day: "火", period: 3, courseId: "programming" },
    { day: "水", period: 3, courseId: "english" },
    { day: "月", period: 4, courseId: "philosophy" },
    { day: "金", period: 4, courseId: "environment" },
    { day: "水", period: 5, courseId: "history" },
];

const TOPICS = [
    "データの整理",
    "平均とばらつき",
    "確率の考え方",
    "正規分布",
    "標本と母集団",
    "推定",
    "仮説検定",
    "相関",
    "回帰分析",
    "まとめ",
];

export const SECTIONS: readonly Section[] = [
    {
        id: "s1",
        title: "第1回 ガイダンス",
        materials: [
            { id: "s1-guide", title: "シラバスと授業の進め方", type: "資料", isNew: true },
            { id: "s1-slides", title: "第1回 講義スライド", type: "資料" },
            { id: "s1-video", title: "第1回 講義動画", type: "動画" },
            { id: "s1-quiz", title: "第1回 確認テスト", type: "テスト" },
        ],
    },
    ...TOPICS.map((topic, index): Section => {
        const number = index + 2;
        return {
            id: `s${number}`,
            title: `第${number}回 ${topic}`,
            materials: [
                { id: `s${number}-slides`, title: `第${number}回 講義スライド`, type: "資料" },
                { id: `s${number}-quiz`, title: `第${number}回 確認テスト`, type: "テスト" },
            ],
        };
    }),
];

const DAYS: readonly Day[] = ["月", "火", "水", "木", "金", "土"];
const PERIODS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

export function courseName(id: string): string | undefined {
    return COURSES.find((course) => course.id === id)?.name;
}

export function togglePin(pins: readonly string[], courseId: string): string[] {
    return pins.includes(courseId) ? pins.filter((id) => id !== courseId) : [...pins, courseId];
}

export function visibleDays(hideSaturday: boolean): readonly Day[] {
    return hideSaturday ? DAYS.filter((day) => day !== "土") : DAYS;
}

export function visiblePeriods(hideLate: boolean): readonly number[] {
    return hideLate ? PERIODS.filter((period) => period <= 5) : PERIODS;
}
