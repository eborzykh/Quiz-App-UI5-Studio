import ODataModel from "sap/ui/model/odata/v2/ODataModel";
import Filter from "sap/ui/model/Filter";
import FilterOperator from "sap/ui/model/FilterOperator";
import Sorter from "sap/ui/model/Sorter";

const PASSING_SCORE = 80;

export interface Quiz {
	TestId: string;
	Description: string;
	Upload_By_Name: string | null;
	UploadOn: Date | string | null;
	UploadAt: ODataTime | null;
	Published: string | null;
	UploadBy: string | null;
	Part_Count: number | null;
	Question_Count: number | null;
}

export interface AIQuizCreateDefaults {
	p_Name: string;
	p_Topic: string;
	p_Count: number;
	p_Key: string | null;
	p_Model: string;
}

export interface AIQuizCloneDefaults {
	p_Name: string;
	p_Count: number;
	p_Difficulty: string;
	p_Progress: string;
	p_Key: string | null;
	p_Model: string;
}

export interface TriviaQuizDefaults {
	p_Name: string;
	p_Category: string | null;
	p_Difficulty: string | null;
	p_Count: number;
}

export interface AIQuizCreateParameters {
	p_Name: string;
	p_Topic: string;
	p_Count: number;
	p_Key: string;
	p_Model: string;
}

export interface AIQuizCloneParameters {
	p_Name: string;
	p_Count: number;
	p_Difficulty: string;
	p_Progress: string;
	p_Key: string;
	p_Model: string;
}

export interface TriviaQuizParameters {
	p_Name: string;
	p_Count: number;
	p_Category?: string;
	p_Difficulty?: string;
}

interface QuestionActivityResult {
	IsInvalid: boolean;
}

export interface AIQuizModelOption {
	Model: string;
	ModelText: string;
}

export interface TriviaCategoryOption {
	Category: string;
	CategoryText: string;
}

export interface TriviaDifficultyOption {
	Difficulty: string;
	DifficultyText: string;
}

export interface AIQuizDifficultyOption {
	Difficulty: string;
	DifficultyText: string;
}

export interface AIQuizProgressOption {
	Progress: string;
	ProgressText: string;
}

export interface ODataTime {
	__edmType: "Edm.Time";
	ms: number;
}

export interface QuizVariant {
	VariantId: string;
	Variant: string;
	Correct: string;
}

export interface QuizQuestion {
	TestId: string;
	QuestionId: string;
	Question: string;
	Explanation: string;
	SortQuestion: string;
	SortPart?: string;
	PartId?: string | null;
	PartDescription?: string | null;
	to_Variant: {
		results: QuizVariant[];
	};
}

export interface QuizPart {
	TestId: string;
	PartId: string;
	Sort: string;
	Description: string;
}

export function hasPartAssignment(partId: string | null | undefined): partId is string {
	const normalizedPartId = partId?.trim();
	return normalizedPartId !== undefined && normalizedPartId.length > 0 && normalizedPartId !== "0";
}

export interface QuizQuestionView extends QuizQuestion {
	answerType: QuizAnswerType;
	variants: QuizVariantView[];
	selectedVariantIndex: number;
	textAnswer: string;
	hasAnswer: boolean;
	feedback: QuizFeedback | null;
}

export type QuizAnswerType = "singleChoice" | "multipleChoice" | "text";
export type QuizMode = "learning" | "exam";
export type QuizFeedback = "correct" | "incorrect";

export interface QuizSessionOptions {
	mode: QuizMode;
	questionCount?: number;
	timeLimitMinutes?: number;
	selectedPartIds?: string[];
	questionProgress?: Record<string, number>;
}

export interface QuizVariantView extends QuizVariant {
	selected: boolean;
}

export interface QuizSession {
	quiz: Quiz;
	questions: QuizQuestion[];
	mode: QuizMode;
	timeLimitMinutes: number;
	answers: Record<string, string[]>;
	textAnswers: Record<string, string>;
	feedback: Record<string, QuizFeedback>;
	selectedPartIds: string[];
}

export interface QuizSessionModel extends QuizSession {
	busy?: boolean;
	currentQuestionIndex: number;
	currentQuestion: QuizQuestionView | null;
	progressPercent: number;
	progressText: string;
	remainingTimeSeconds: number;
	timerText: string;
	successFeedbackVisible: boolean;
}

export interface QuizResultQuestion {
	QuestionId: string;
	Question: string;
	Explanation: string;
	answered: boolean;
	isCorrect: boolean;
	selectedAnswerText: string;
	correctAnswerText: string;
}

export interface QuizResult {
	quiz: Quiz;
	mode: QuizMode;
	timeLimitMinutes: number;
	scorePercent: number;
	passingScore: number;
	passed: boolean;
	correctCount: number;
	incorrectCount: number;
	unansweredCount: number;
	totalCount: number;
	questions: QuizResultQuestion[];
	selectedPartIds: string[];
}

interface ODataCollection<T> {
	results: T[];
}

interface ODataError {
	message?: string;
	response?: {
		statusText?: string;
	};
}

export function getErrorMessage(error: unknown): string {
	if (error instanceof Error) {
		return error.message;
	}

	if (typeof error === "object" && error !== null && "message" in error) {
		const message = (error as ODataError).message;
		if (message) {
			return message;
		}
		const statusText = (error as ODataError).response?.statusText;
		if (statusText) {
			return statusText;
		}
	}

	return "";
}

export default class QuizService {
	private currentUserPromise: Promise<string> | undefined;

	public constructor(private readonly model: ODataModel | null = null) {}

	public getCurrentUser(): Promise<string> {
		if (this.currentUserPromise === undefined) {
			this.currentUserPromise = this.readCurrentUser().catch((error: unknown) => {
				this.currentUserPromise = undefined;
				throw error;
			});
		}
		return this.currentUserPromise;
	}

	private async readCurrentUser(): Promise<string> {
		const model = this.getODataModel();
		await model.metadataLoaded(true);
		return new Promise((resolve, reject) => {
			model.read("/Current_User", {
				urlParameters: {$top: "2"},
				success: (data: object) => {
					if (!data || typeof data !== "object") {
						reject(new Error("The Current_User response is invalid."));
						return;
					}
					const response = data as {results?: Array<{UserId?: unknown} | null>; __next?: string};
					const userId = response.results?.[0]?.UserId;
					if (
						!Array.isArray(response.results) ||
						response.results.length !== 1 ||
						response.__next ||
						typeof userId !== "string" ||
						!userId.trim() ||
						userId.length > 12
					) {
						reject(new Error("The Current_User response does not contain exactly one valid user ID."));
						return;
					}
					resolve(userId);
				},
				error: (error: ODataError) => {
					reject(new Error(error.message ?? error.response?.statusText ?? "Current_User request failed."));
				}
			});
		});
	}

	public async getQuizzes(): Promise<Quiz[]> {
		const currentUser = await this.getCurrentUser();
		return this.readCollection<Quiz>("/Quiz", {
			filters: [
				new Filter({
					filters: [
						new Filter("Published", FilterOperator.EQ, "X"),
						new Filter("UploadBy", FilterOperator.EQ, currentUser)
					],
					and: false
				})
			],
			sorters: [new Sorter("Description")]
		});
	}

	public async getQuiz(testId: string): Promise<Quiz | undefined> {
		const currentUser = await this.getCurrentUser();
		const quizzes = await this.readCollection<Quiz>("/Quiz", {
			filters: [
				new Filter("TestId", FilterOperator.EQ, testId),
				new Filter({
					filters: [
						new Filter("Published", FilterOperator.EQ, "X"),
						new Filter("UploadBy", FilterOperator.EQ, currentUser)
					],
					and: false
				})
			]
		});
		return quizzes[0];
	}

	public publishQuiz(testId: string): Promise<void> {
		return this.callQuizAction("/Publish", testId);
	}

	public unpublishQuiz(testId: string): Promise<void> {
		return this.callQuizAction("/Unpublish", testId);
	}

	public setQuestionCorrect(testId: string, questionId: string): Promise<void> {
		return this.callQuestionActivity("/activitySetCorrect", testId, questionId);
	}

	public setQuestionIncorrect(testId: string, questionId: string): Promise<void> {
		return this.callQuestionActivity("/activitySetIncorrect", testId, questionId);
	}

	public getAIQuizCreateDefaults(): Promise<AIQuizCreateDefaults> {
		return this.callFunctionImport("/GetDfltsFor_AIQuizCreate", "GET");
	}

	public getAIQuizCloneDefaults(testId: string): Promise<AIQuizCloneDefaults> {
		return this.callFunctionImport("/GetDfltsFor_AIQuizClone", "GET", {TestId: testId});
	}

	public getTriviaQuizDefaults(): Promise<TriviaQuizDefaults> {
		return this.callFunctionImport("/GetDfltsFor_triviaQuiz", "GET");
	}

	public getAIQuizModelOptions(): Promise<AIQuizModelOption[]> {
		return this.readCollection<AIQuizModelOption>("/ZZNEPT_QZ_I_AI_MODEL_VH", {
			sorters: [new Sorter("ModelText")]
		});
	}

	public getTriviaCategoryOptions(): Promise<TriviaCategoryOption[]> {
		return this.readCollection<TriviaCategoryOption>("/ZZNEPT_QZ_I_TRIVIA_CAT_QUER_VH", {
			sorters: [new Sorter("CategoryText")]
		});
	}

	public getTriviaDifficultyOptions(): Promise<TriviaDifficultyOption[]> {
		return this.readCollection<TriviaDifficultyOption>("/ZZNEPT_QZ_I_TRIVIA_DIFFPAR_VH", {
			sorters: [new Sorter("DifficultyText")]
		});
	}

	public getAIQuizDifficultyOptions(): Promise<AIQuizDifficultyOption[]> {
		return this.readCollection<AIQuizDifficultyOption>("/ZZNEPT_QZ_I_AI_DIFFPAR_VH", {
			sorters: [new Sorter("DifficultyText")]
		});
	}

	public getAIQuizProgressOptions(): Promise<AIQuizProgressOption[]> {
		return this.readCollection<AIQuizProgressOption>("/ZZNEPT_QZ_I_AI_PROGRESS_VH", {
			sorters: [new Sorter("ProgressText")]
		});
	}

	public createAIQuiz(parameters: AIQuizCreateParameters): Promise<Pick<Quiz, "TestId"> | undefined> {
		return this.callQuizCreationAction("/AIQuizCreate", {
			p_Name: parameters.p_Name,
			p_Topic: parameters.p_Topic,
			p_Count: String(parameters.p_Count),
			p_Key: parameters.p_Key,
			p_Model: parameters.p_Model
		});
	}

	public cloneAIQuiz(testId: string, parameters: AIQuizCloneParameters): Promise<Pick<Quiz, "TestId"> | undefined> {
		return this.callQuizCreationAction("/AIQuizClone", {
			TestId: testId,
			p_Name: parameters.p_Name,
			p_Count: String(parameters.p_Count),
			p_Difficulty: parameters.p_Difficulty,
			p_Progress: parameters.p_Progress,
			p_Key: parameters.p_Key,
			p_Model: parameters.p_Model
		});
	}

	public createTriviaQuiz(parameters: TriviaQuizParameters): Promise<Pick<Quiz, "TestId"> | undefined> {
		const urlParameters: Record<string, string> = {
			p_Name: parameters.p_Name,
			p_Count: String(parameters.p_Count)
		};
		if (parameters.p_Category !== undefined) {
			urlParameters.p_Category = parameters.p_Category;
		}
		if (parameters.p_Difficulty !== undefined) {
			urlParameters.p_Difficulty = parameters.p_Difficulty;
		}
		return this.callQuizCreationAction("/triviaQuiz", urlParameters);
	}

	public async getParts(testId: string): Promise<QuizPart[]> {
		const parts = await this.readCollection<QuizPart>("/Part", {
			filters: [new Filter("TestId", FilterOperator.EQ, testId)]
		});
		return parts.sort((first, second) =>
			first.Sort.localeCompare(second.Sort, undefined, {numeric: true})
		);
	}

	public getQuestions(testId: string): Promise<QuizQuestion[]> {
		return this.readCollection<QuizQuestion>("/Question", {
			filters: [new Filter("TestId", FilterOperator.EQ, testId)],
			urlParameters: {
				$expand: "to_Variant"
			}
		}).then((questions) =>
			questions.map((question) => ({
				...question,
				to_Variant: {
					results: [...question.to_Variant.results].sort(
						(first, second) =>
							first.VariantId.localeCompare(second.VariantId, undefined, {numeric: true})
					)
				}
			}))
		);
	}

	public static createSession(
		quiz: Quiz,
		questions: QuizQuestion[],
		options: QuizSessionOptions,
		random: () => number = Math.random
	): QuizSession {
		if (questions.length === 0) {
			throw new Error("Cannot start a quiz that has no questions.");
		}

		let sessionQuestions = questions;
		let timeLimitMinutes = 0;
		if (options.mode === "exam") {
			const questionCount = options.questionCount;
			timeLimitMinutes = options.timeLimitMinutes ?? 0;
			if (
				!Number.isInteger(questionCount) ||
				questionCount === undefined ||
				questionCount < 1 ||
				questionCount > questions.length ||
				!Number.isInteger(timeLimitMinutes) ||
				timeLimitMinutes < 1
			) {
				throw new Error("Exam mode requires a valid question count and time limit.");
			}
			sessionQuestions = QuizService.shuffle(questions, random).slice(0, questionCount);
		} else {
			sessionQuestions = QuizService.orderLearningQuestions(questions, options.questionProgress ?? {}, random);
		}

		return {
			quiz,
			questions: sessionQuestions.map((question) => QuizService.prepareAnswerOptions(question, random)),
			mode: options.mode,
			timeLimitMinutes,
			answers: {},
			textAnswers: {},
			feedback: {},
			selectedPartIds: options.selectedPartIds ?? []
		};
	}

	private static prepareAnswerOptions(question: QuizQuestion, random: () => number): QuizQuestion {
		const variants = question.to_Variant.results;
		const hasSequenceMarkers = variants.some((variant) => /^\s*(?:\d+|[A-Z])\.\s/.test(variant.Variant));
		if (variants.length < 2 || hasSequenceMarkers) {
			return question;
		}

		return {
			...question,
			to_Variant: {
				results: QuizService.shuffle(variants, random)
			}
		};
	}

	public static orderLearningQuestions(
		questions: QuizQuestion[],
		questionProgress: Record<string, number>,
		random: () => number = Math.random
	): QuizQuestion[] {
		const groups: QuizQuestion[][] = [[], [], [], []];
		for (const question of questions) {
			const progress = questionProgress[`${question.TestId}\u0000${question.QuestionId}`] ?? 0;
			const groupIndex = progress === 0 ? 0 : progress === 1 ? 1 : progress < 5 ? 2 : 3;
			groups[groupIndex].push(question);
		}
		return groups.flatMap((group) => QuizService.shuffle(group, random));
	}

	private static shuffle<T>(values: T[], random: () => number = Math.random): T[] {
		const shuffled = [...values];
		for (let index = shuffled.length - 1; index > 0; index -= 1) {
			const otherIndex = Math.floor(random() * (index + 1));
			[shuffled[index], shuffled[otherIndex]] = [shuffled[otherIndex], shuffled[index]];
		}
		return shuffled;
	}

	public setAnswer(
		session: QuizSession,
		questionId: string,
		variantId: string,
		selected: boolean
	): QuizSession {
		if (session.mode === "learning" && session.feedback[questionId]) {
			return session;
		}
		const selectedAnswers = session.answers[questionId] ?? [];
		const question = session.questions.find((item) => item.QuestionId === questionId);
		const isMultipleChoice = question ? QuizService.getAnswerType(question) === "multipleChoice" : false;
		const nextAnswers = selected
			? isMultipleChoice
				? selectedAnswers.includes(variantId)
					? selectedAnswers
					: [...selectedAnswers, variantId]
				: [variantId]
			: selectedAnswers.filter((answerId) => answerId !== variantId);
		const feedback = {...session.feedback};
		delete feedback[questionId];

		return {
			...session,
			feedback,
			answers: {
				...session.answers,
				[questionId]: nextAnswers
			}
		};
	}

	public setTextAnswer(session: QuizSession, questionId: string, value: string): QuizSession {
		if (session.mode === "learning" && session.feedback[questionId]) {
			return session;
		}
		const feedback = {...session.feedback};
		delete feedback[questionId];
		return {
			...session,
			feedback,
			textAnswers: {
				...session.textAnswers,
				[questionId]: value
			}
		};
	}

	public skipQuestion(session: QuizSession, questionId: string): QuizSession {
		const answers = {...session.answers};
		const textAnswers = {...session.textAnswers};
		const feedback = {...session.feedback};
		delete answers[questionId];
		delete textAnswers[questionId];
		delete feedback[questionId];

		return {...session, answers, textAnswers, feedback};
	}

	public evaluateAnswer(session: QuizSession, questionId: string): QuizSession {
		if (session.mode === "learning" && session.feedback[questionId]) {
			return session;
		}
		const question = session.questions.find((item) => item.QuestionId === questionId);
		if (!question) {
			throw new Error(`Question ${questionId} is not part of this quiz session.`);
		}

		const result = QuizService.getQuestionResult(session, question);
		if (!result.answered) {
			return session;
		}

		return {
			...session,
			feedback: {
				...session.feedback,
				[questionId]: result.isCorrect ? "correct" : "incorrect"
			}
		};
	}

	public getQuestionView(session: QuizSession, index: number): QuizQuestionView | null {
		const question = session.questions[index];
		if (!question) {
			return null;
		}

		const selectedAnswers = new Set(session.answers[question.QuestionId] ?? []);
		const answerType = QuizService.getAnswerType(question);
		const textAnswer = session.textAnswers[question.QuestionId] ?? "";
		const hasAnswer = answerType === "text" ? textAnswer.trim().length > 0 : selectedAnswers.size > 0;
		return {
			...question,
			answerType,
			variants: question.to_Variant.results.map((variant) => ({
				...variant,
				selected: selectedAnswers.has(variant.VariantId)
			})),
			selectedVariantIndex:
				answerType === "singleChoice"
					? question.to_Variant.results.findIndex((variant) => selectedAnswers.has(variant.VariantId))
					: -1,
			textAnswer,
			hasAnswer,
			feedback: session.feedback[question.QuestionId] ?? null
		};
	}

	public static getAnswerType(question: QuizQuestion): QuizAnswerType {
		if (question.to_Variant.results.length === 1) {
			return "text";
		}

		const correctAnswerCount = question.to_Variant.results.filter((variant) => variant.Correct === "X").length;
		return correctAnswerCount > 1 ? "multipleChoice" : "singleChoice";
	}

	public evaluate(session: QuizSession): QuizResult {
		return QuizService.evaluateSession(session);
	}

	public static getAnsweredQuestionCount(session: QuizSession): number {
		return session.questions.filter((question) => QuizService.getQuestionResult(session, question).answered).length;
	}

	public static evaluateSession(session: QuizSession): QuizResult {
		const questions = session.questions.map((question) => QuizService.getQuestionResult(session, question));
		const correctCount = questions.filter((question) => question.isCorrect).length;
		const totalCount = questions.length;
		const answeredCount = questions.filter((question) => question.answered).length;

		return {
			quiz: session.quiz,
			mode: session.mode,
			timeLimitMinutes: session.timeLimitMinutes,
			scorePercent: Math.round((correctCount / totalCount) * 100),
			passingScore: PASSING_SCORE,
			passed: correctCount / totalCount >= PASSING_SCORE / 100,
			correctCount,
			incorrectCount: answeredCount - correctCount,
			unansweredCount: totalCount - answeredCount,
			totalCount,
			questions,
			selectedPartIds: session.selectedPartIds
		};
	}

	private static getQuestionResult(session: QuizSession, question: QuizQuestion): QuizResultQuestion {
		const selectedIds = session.answers[question.QuestionId] ?? [];
		const answerType = QuizService.getAnswerType(question);
		const textAnswer = session.textAnswers[question.QuestionId] ?? "";
		const correctVariants =
			answerType === "text"
				? question.to_Variant.results
				: question.to_Variant.results.filter((variant) => variant.Correct === "X");
		const selectedVariants = question.to_Variant.results.filter((variant) =>
			selectedIds.includes(variant.VariantId)
		);
		const selectedSet = new Set(selectedIds);
		const isTextAnswer = answerType === "text";
		const answered = isTextAnswer ? textAnswer.trim().length > 0 : selectedVariants.length > 0;
		const isCorrect = isTextAnswer
			? answered &&
				textAnswer.trim().toLowerCase() === (correctVariants[0]?.Variant ?? "").trim().toLowerCase()
			: correctVariants.length > 0 &&
				selectedSet.size === correctVariants.length &&
				correctVariants.every((variant) => selectedSet.has(variant.VariantId));

		return {
			QuestionId: question.QuestionId,
			Question: question.Question,
			Explanation: question.Explanation,
			answered,
			isCorrect,
			selectedAnswerText: isTextAnswer
				? textAnswer.trim()
				: selectedVariants.map((variant) => variant.Variant).join(", "),
			correctAnswerText: correctVariants.map((variant) => variant.Variant).join(", ")
		};
	}

	private async callQuizAction(action: "/Publish" | "/Unpublish", testId: string): Promise<void> {
		const model = this.getODataModel();
		await model.metadataLoaded(true);
		await model
			.callFunction(action, {
				method: "POST",
				urlParameters: {TestId: testId}
			})
			.contextCreated();
	}

	private async callQuestionActivity(
		action: "/activitySetCorrect" | "/activitySetIncorrect",
		testId: string,
		questionId: string
	): Promise<void> {
		const result = await this.callFunctionImport<QuestionActivityResult>(action, "POST", {
			TestId: testId,
			QuestionId: questionId
		});
		if (result.IsInvalid) {
			throw new Error(`${action.slice(1)} rejected the learning progress update.`);
		}
	}

	private async callQuizCreationAction(
		functionName: "/AIQuizCreate" | "/AIQuizClone" | "/triviaQuiz",
		urlParameters: Record<string, string>
	): Promise<Pick<Quiz, "TestId"> | undefined> {
		const data = await this.callFunctionImportResponse(functionName, "POST", urlParameters);
		const resultName = functionName.slice(1);
		const result = typeof data === "object" && data !== null && resultName in data
			? (data as Record<string, unknown>)[resultName]
			: data;
		if (
			typeof result === "object" &&
			result !== null &&
			"TestId" in result &&
			typeof result.TestId === "string" &&
			result.TestId.trim()
		) {
			return {TestId: result.TestId};
		}
		return undefined;
	}

	private async callFunctionImport<T>(
		functionName: string,
		method: "GET" | "POST",
		urlParameters: Record<string, string> = {}
	): Promise<T> {
		const data = await this.callFunctionImportResponse(functionName, method, urlParameters);
		const result = typeof data === "object" && data !== null
			? (data as Record<string, T>)[functionName.slice(1)]
			: undefined;
		if (result === undefined || result === null) {
			throw new Error(`The ${functionName} function import returned no result.`);
		}
		return result;
	}

	private async callFunctionImportResponse(
		functionName: string,
		method: "GET" | "POST",
		urlParameters: Record<string, string>
	): Promise<unknown> {
		const model = this.getODataModel();
		await model.metadataLoaded(true);
		return new Promise<unknown>((resolve, reject) => {
			model.callFunction(functionName, {
				method,
				urlParameters,
				success: (data: object) => resolve(data),
				error: (error: ODataError) => {
					const message = getErrorMessage(error);
					reject(new Error(message || `The ${functionName} function import failed.`));
				}
			});
		});
	}

	private async readCollection<T>(
		path: string,
		parameters: {
			filters?: Filter[];
			sorters?: Sorter[];
			urlParameters?: Record<string, string>;
		} = {}
	): Promise<T[]> {
		const model = this.getODataModel();
		await model.metadataLoaded(true);
		return new Promise((resolve, reject) => {
			model.read(path, {
				...parameters,
				success: (data: object) => resolve((data as ODataCollection<T>).results),
				error: (error: ODataError) => {
					const message = error.message ?? error.response?.statusText;
					reject(new Error(message ?? ""));
				}
			});
		});
	}

	private getODataModel(): ODataModel {
		if (!this.model) {
			throw new Error("This operation requires the live Quiz OData service.");
		}
		return this.model;
	}
}
