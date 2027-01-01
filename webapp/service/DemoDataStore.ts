import {getQuizIdentity, type UsageRecord} from "./UsageService";
import type {ODataTime, Quiz, QuizPart, QuizQuestion} from "./QuizService";

type DemoUsageFixture = Omit<UsageRecord, "UploadOn" | "to_Usage_Details"> & {
	UploadOn: string | Date;
	UploadAt: ODataTime;
	Total: number;
	Percentage: number;
	Correct: number;
	Improved: number;
	Incorrect: number;
	Unanswered: number;
	LastOn: string | Date;
	questionProgress: number[];
};

export interface DemoFixture {
	currentUser: string;
	quizzes: Quiz[];
	parts: QuizPart[];
	questions: QuizQuestion[];
	usage: DemoUsageFixture[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateValue(value: unknown): value is string | Date {
	if (value instanceof Date) {
		return Number.isFinite(value.getTime());
	}
	return (
		typeof value === "string" &&
		/^\d{4}-\d{2}-\d{2}$/.test(value) &&
		Number.isFinite(Date.parse(`${value}T00:00:00`))
	);
}

function isDateTimeValue(value: unknown): value is string | Date {
	return (
		value instanceof Date
			? Number.isFinite(value.getTime())
			: typeof value === "string" && Number.isFinite(Date.parse(value))
	);
}

function isODataTime(value: unknown): value is ODataTime {
	return (
		isRecord(value) &&
		value.__edmType === "Edm.Time" &&
		typeof value.ms === "number" &&
		Number.isInteger(value.ms) &&
		value.ms >= 0 &&
		value.ms < 86400000
	);
}

function isDigitId(value: unknown): value is string {
	return typeof value === "string" && /^[0-9]+$/.test(value);
}

function isQuiz(value: unknown): value is Quiz {
	return (
		isRecord(value) &&
		isDigitId(value.TestId) &&
		typeof value.Description === "string" &&
		(typeof value.Upload_By_Name === "string" || value.Upload_By_Name === null) &&
		isDateValue(value.UploadOn) &&
		isODataTime(value.UploadAt) &&
		(typeof value.Published === "string" || value.Published === null) &&
		(typeof value.UploadBy === "string" || value.UploadBy === null) &&
		typeof value.Part_Count === "number" &&
		Number.isInteger(value.Part_Count) &&
		typeof value.Question_Count === "number" &&
		Number.isInteger(value.Question_Count)
	);
}

function isPart(value: unknown): value is QuizPart {
	return (
		isRecord(value) &&
		isDigitId(value.TestId) &&
		isDigitId(value.PartId) &&
		typeof value.Sort === "string" &&
		typeof value.Description === "string"
	);
}

function isQuestion(value: unknown): value is QuizQuestion {
	if (
		!isRecord(value) ||
		!isDigitId(value.TestId) ||
		!isDigitId(value.QuestionId) ||
		typeof value.Question !== "string" ||
		typeof value.Explanation !== "string" ||
		typeof value.SortQuestion !== "string" ||
		typeof value.SortPart !== "string" ||
		typeof value.PartId !== "string" ||
		typeof value.PartDescription !== "string" ||
		!isRecord(value.to_Variant) ||
		!Array.isArray(value.to_Variant.results)
	) {
		return false;
	}
	return value.to_Variant.results.every(
		(variant) =>
			isRecord(variant) &&
			isDigitId(variant.VariantId) &&
			typeof variant.Variant === "string" &&
			(variant.Correct === "X" || variant.Correct === "")
	);
}

function isUsage(value: unknown): value is DemoUsageFixture {
	return (
		isRecord(value) &&
		isDigitId(value.SyncId) &&
		typeof value.SyncBy === "string" &&
		value.SyncBy.trim().length > 0 &&
		isDigitId(value.TestId) &&
		isDateValue(value.UploadOn) &&
		isODataTime(value.UploadAt) &&
		typeof value.Total === "number" &&
		Number.isInteger(value.Total) &&
		typeof value.Percentage === "number" &&
		Number.isFinite(value.Percentage) &&
		typeof value.Correct === "number" &&
		typeof value.Improved === "number" &&
		typeof value.Incorrect === "number" &&
		typeof value.Unanswered === "number" &&
		isDateTimeValue(value.LastOn) &&
		Array.isArray(value.questionProgress) &&
		value.questionProgress.every(
			(progress) => typeof progress === "number" && Number.isInteger(progress) && progress >= 0 && progress <= 5
		)
	);
}

function toLocalDate(value: string | Date): Date {
	if (value instanceof Date) {
		return new Date(value.getTime());
	}
	const [year, month, day] = value.split("-").map(Number);
	return new Date(year, month - 1, day);
}

function normalizeFixture(fixture: DemoFixture): DemoFixture {
	const quizzes = fixture.quizzes.map((quiz) => ({...quiz, UploadOn: toLocalDate(quiz.UploadOn)}));
	const quizzesById = new Map(quizzes.map((quiz) => [quiz.TestId, quiz]));
	return {
		...fixture,
		quizzes,
		usage: fixture.usage.map((usage) => {
			const quiz = quizzesById.get(usage.TestId);
			if (!quiz) {
				throw new Error(`Demo usage ${usage.SyncId} refers to missing quiz ${usage.TestId}.`);
			}
			return {
				...usage,
				UploadOn: quiz.UploadOn,
				UploadAt: quiz.UploadAt,
				LastOn: usage.LastOn instanceof Date ? new Date(usage.LastOn.getTime()) : usage.LastOn
			};
		})
	};
}

export function validateDemoFixture(value: unknown): DemoFixture {
	if (
		!isRecord(value) ||
		typeof value.currentUser !== "string" ||
		!Array.isArray(value.quizzes) ||
		!value.quizzes.every(isQuiz) ||
		!Array.isArray(value.parts) ||
		!value.parts.every(isPart) ||
		!Array.isArray(value.questions) ||
		!value.questions.every(isQuestion) ||
		!Array.isArray(value.usage) ||
		!value.usage.every(isUsage)
	) {
		throw new Error("The demo fixture has an invalid structure.");
	}

	const fixture: DemoFixture = {
		currentUser: value.currentUser,
		quizzes: value.quizzes,
		parts: value.parts,
		questions: value.questions,
		usage: value.usage
	};
	if (!fixture.currentUser.trim()) {
		throw new Error("The demo fixture must define a current user.");
	}

	const quizById = new Map<string, Quiz>();
	for (const quiz of fixture.quizzes) {
		if (quiz.TestId.length > 4 || quizById.has(quiz.TestId)) {
			throw new Error(`Demo quiz ${quiz.TestId} has an invalid ID or duplicate key.`);
		}
		if (quiz.Published !== "X" && quiz.Published !== "") {
			throw new Error(`Demo quiz ${quiz.TestId} has an invalid publication status.`);
		}
		quizById.set(quiz.TestId, quiz);
	}
	const partsByQuiz = new Map<string, QuizPart[]>();
	for (const part of fixture.parts) {
		if (!quizById.has(part.TestId)) {
			throw new Error(`Demo part ${part.PartId} refers to missing quiz ${part.TestId}.`);
		}
		if (part.PartId === "0") {
			throw new Error(`Demo quiz ${part.TestId} uses reserved part ID 0.`);
		}
		const parts = partsByQuiz.get(part.TestId) ?? [];
		if (parts.some((existing) => existing.PartId === part.PartId)) {
			throw new Error(`Demo quiz ${part.TestId} has duplicate part ID ${part.PartId}.`);
		}
		parts.push(part);
		partsByQuiz.set(part.TestId, parts);
	}

	const questionsByQuiz = new Map<string, QuizQuestion[]>();
	for (const question of fixture.questions) {
		const quiz = quizById.get(question.TestId);
		if (!quiz) {
			throw new Error(`Demo question ${question.QuestionId} refers to missing quiz ${question.TestId}.`);
		}
		if (question.QuestionId.length > 4) {
			throw new Error(`Demo question ID ${question.QuestionId} exceeds four digits.`);
		}
		const questions = questionsByQuiz.get(question.TestId) ?? [];
		if (questions.some((existing) => existing.QuestionId === question.QuestionId)) {
			throw new Error(`Demo quiz ${question.TestId} has duplicate question ID ${question.QuestionId}.`);
		}
		const assignedParts = partsByQuiz.get(question.TestId) ?? [];
		if (
			(assignedParts.length === 0 && question.PartId !== "0") ||
			(assignedParts.length > 0 && !assignedParts.some((part) => part.PartId === question.PartId))
		) {
			throw new Error(`Demo question ${question.QuestionId} has an invalid part assignment.`);
		}
		const variants = question.to_Variant.results;
		if (
			variants.length === 0 ||
			new Set(variants.map((variant) => variant.VariantId)).size !== variants.length ||
			(variants.length > 1 && !variants.some((variant) => variant.Correct === "X"))
		) {
			throw new Error(`Demo question ${question.QuestionId} has invalid answer variants.`);
		}
		questions.push(question);
		questionsByQuiz.set(question.TestId, questions);
	}

	for (const quiz of fixture.quizzes) {
		const questions = questionsByQuiz.get(quiz.TestId) ?? [];
		const parts = partsByQuiz.get(quiz.TestId) ?? [];
		if (questions.length !== quiz.Question_Count || parts.length !== quiz.Part_Count) {
			throw new Error(`Demo quiz ${quiz.TestId} has inconsistent question or part counts.`);
		}
	}

	const usageKeys = new Set<string>();
	const usageIds = new Set<string>();
	for (const usage of fixture.usage) {
		if (usageIds.has(usage.SyncId)) {
			throw new Error(`Demo fixture has duplicate usage ID ${usage.SyncId}.`);
		}
		usageIds.add(usage.SyncId);
		const quiz = quizById.get(usage.TestId);
		const questions = questionsByQuiz.get(usage.TestId) ?? [];
		if (!quiz || !usage.UploadAt || getQuizIdentity(usage) !== getQuizIdentity(quiz)) {
			throw new Error(`Demo usage ${usage.SyncId} does not match the upload identity of its quiz.`);
		}
		if (usage.Total !== quiz.Question_Count || usage.questionProgress.length !== questions.length) {
			throw new Error(`Demo usage ${usage.SyncId} has an invalid total or question-progress length.`);
		}
		const correct = usage.questionProgress.filter((progress) => progress === 5).length;
		const improved = usage.questionProgress.filter((progress) => progress >= 2 && progress <= 4).length;
		const incorrect = usage.questionProgress.filter((progress) => progress === 1).length;
		const unanswered = usage.questionProgress.filter((progress) => progress === 0).length;
		const percentage = usage.Total === 0
			? 0
			: Math.round(((correct + improved) / usage.Total) * 10000) / 100;
		if (
			usage.Correct !== correct ||
			usage.Improved !== improved ||
			usage.Incorrect !== incorrect ||
			usage.Unanswered !== unanswered ||
			usage.Percentage !== percentage
		) {
			throw new Error(`Demo usage ${usage.SyncId} has inconsistent progress totals.`);
		}
		const key = `${usage.SyncBy}\u0000${getQuizIdentity(usage)}`;
		if (usageKeys.has(key)) {
			throw new Error(`Demo fixture has duplicate usage for ${usage.SyncBy} and quiz ${quiz.TestId}.`);
		}
		usageKeys.add(key);
	}

	return normalizeFixture(fixture);
}

async function fetchDemoFixture(): Promise<DemoFixture> {
	const path = sap.ui.require.toUrl("io/github/eborzykh/quizstudio/testdata/demoData.json");
	const response = await fetch(path, {cache: "no-store"});
	if (!response.ok) {
		throw new Error(`Demo fixture request failed with HTTP ${response.status}.`);
	}
	return validateDemoFixture(await response.json());
}

export default class DemoDataStore {
	private fixturePromise: Promise<DemoFixture> | undefined;

	public getFixture(): Promise<DemoFixture> {
		this.fixturePromise ??= fetchDemoFixture();
		return this.fixturePromise;
	}

	public async reload(): Promise<void> {
		this.fixturePromise = fetchDemoFixture();
		await this.fixturePromise;
	}

	public async getUsageRecords(): Promise<UsageRecord[]> {
		const fixture = await this.getFixture();
		const questionGroups = new Map<string, QuizQuestion[]>();
		for (const question of fixture.questions) {
			const questions = questionGroups.get(question.TestId) ?? [];
			questions.push(question);
			questionGroups.set(question.TestId, questions);
		}

		return fixture.usage.map((usage) => {
			const questions = questionGroups.get(usage.TestId) ?? [];
			const groupedQuestions = new Map<number, Array<{TestId: string; QuestionId: string; Progress: string}>>();
			usage.questionProgress.forEach((progress, index) => {
				const question = questions[index];
				if (!question) {
					throw new Error(`Demo usage ${usage.SyncId} references a missing question.`);
				}
				const group = groupedQuestions.get(progress) ?? [];
				group.push({TestId: usage.TestId, QuestionId: question.QuestionId, Progress: String(progress)});
				groupedQuestions.set(progress, group);
			});
			const record: Omit<DemoUsageFixture, "questionProgress" | "Incorrect" | "Unanswered"> = {
				SyncId: usage.SyncId,
				SyncBy: usage.SyncBy,
				TestId: usage.TestId,
				UploadOn: usage.UploadOn,
				UploadAt: usage.UploadAt,
				Total: usage.Total,
				Percentage: usage.Percentage,
				Correct: usage.Correct,
				Improved: usage.Improved,
				LastOn: usage.LastOn
			};
			return {
				...record,
				to_Usage_Details: {
					results: [...groupedQuestions.entries()].map(([progress, questionsForProgress]) => ({
						SyncId: usage.SyncId,
						Progress: String(progress),
						to_Usage_Questions: {results: questionsForProgress}
					}))
				}
			};
		});
	}

	public async updateQuestionProgress(testId: string, questionId: string, isCorrect: boolean): Promise<void> {
		const fixture = await this.getFixture();
		const quiz = fixture.quizzes.find((item) => item.TestId === testId);
		const questions = fixture.questions.filter((item) => item.TestId === testId);
		const questionIndex = questions.findIndex((item) => item.QuestionId === questionId);
		if (!quiz || questionIndex < 0) {
			throw new Error(`Demo question ${questionId} does not exist in quiz ${testId}.`);
		}

		let usage = fixture.usage.find((item) => item.SyncBy === fixture.currentUser && item.TestId === testId);
		if (!usage) {
			const maxSyncId = fixture.usage.reduce((highest, item) => {
				const id = BigInt(item.SyncId);
				return id > highest ? id : highest;
			}, 0n);
			const nextSyncId = String(maxSyncId + 1n).padStart(4, "0");
			usage = {
				SyncId: nextSyncId,
				SyncBy: fixture.currentUser,
				TestId: testId,
				UploadOn: quiz.UploadOn,
				UploadAt: quiz.UploadAt,
				Total: questions.length,
				Percentage: 0,
				Correct: 0,
				Improved: 0,
				Incorrect: 0,
				Unanswered: questions.length,
				LastOn: new Date().toISOString(),
				questionProgress: Array.from({length: questions.length}, () => 0)
			};
			fixture.usage.push(usage);
		}

		const previous = usage.questionProgress[questionIndex] ?? 0;
		usage.questionProgress[questionIndex] = isCorrect
			? previous === 0
				? 5
				: Math.min(previous + 1, 5)
			: 1;
		const progressValues = usage.questionProgress;
		usage.Correct = progressValues.filter((progress) => progress === 5).length;
		usage.Improved = progressValues.filter((progress) => progress >= 2 && progress <= 4).length;
		usage.Incorrect = progressValues.filter((progress) => progress === 1).length;
		usage.Unanswered = progressValues.filter((progress) => progress === 0).length;
		usage.Percentage = Math.round(((usage.Correct + usage.Improved) / usage.Total) * 10000) / 100;
		usage.LastOn = new Date().toISOString();
	}
}
