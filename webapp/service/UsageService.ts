import ODataModel from "sap/ui/model/odata/v2/ODataModel";
import Filter from "sap/ui/model/Filter";
import type QuizService from "./QuizService";
import type {ODataTime, Quiz} from "./QuizService";

export interface QuizProgress {
	total: number;
	correct: number;
	improved: number;
	incorrect: number;
	unanswered: number;
	completionPercent: number;
	questionCompletionPercent: number;
	attendeeCount: number;
	lastAttendedOn: Date | string | null;
	questionProgress: Record<string, number>;
}

interface UsageQuestion {
	TestId: string;
	QuestionId: string;
	Progress: string;
}

interface UsageDetail {
	SyncId: string;
	Progress: string;
	to_Usage_Questions?: {
		results: UsageQuestion[];
	};
}

export interface UsageRecord {
	SyncId: string;
	SyncBy: string;
	TestId: string;
	UploadOn: Date | string | null;
	UploadAt: ODataTime | null;
	Total?: number | string | null;
	Percentage?: number | string | null;
	Correct?: number | string | null;
	Improved?: number | string | null;
	LastOn?: Date | string | null;
	to_Usage_Details?: {
		results: UsageDetail[];
	};
}

export interface WelcomeQuiz extends Quiz {
	completionPercent: number;
	completedQuestions?: number;
	masteredQuestions?: number;
	attendeeCount?: number;
	lastAttendedOn?: Date | string | null;
}

export interface BestPlayerSummary {
	Rank: number;
	SyncBy: string;
	Mastered: number;
	Completed: number;
}

export interface WelcomeAchievements {
	completedQuiz: boolean;
	masteredQuiz: boolean;
	publishedQuiz: boolean;
}

export interface WelcomePageData {
	progressSummary: {
		mastered: number;
		completed: number;
		needsPractice: number;
	};
	achievements: WelcomeAchievements;
	continueLearning: WelcomeQuiz[];
	notMasteredQuizzes: WelcomeQuiz[];
	trendingQuizzes: WelcomeQuiz[];
	recentlyAddedQuizzes: WelcomeQuiz[];
	bestPlayers: BestPlayerSummary[];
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

interface UsageMetrics {
	total: number;
	correct: number;
	improved: number;
	completionPercent: number;
	mastered: boolean;
}

export function getQuizIdentity(quiz: Pick<Quiz, "TestId" | "UploadOn" | "UploadAt">): string {
	const uploadDate = formatUploadDate(quiz.UploadOn);
	const uploadTime = quiz.UploadAt?.ms;
	if (!uploadDate || uploadTime === undefined) {
		return "";
	}

	return `${quiz.TestId}\u0000${uploadDate}\u0000${uploadTime}`;
}

function formatUploadDate(value: Date | string | null): string {
	if (!value) {
		return "";
	}
	if (typeof value === "string") {
		return value.slice(0, 10);
	}

	const year = value.getFullYear();
	const month = String(value.getMonth() + 1).padStart(2, "0");
	const day = String(value.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

function createEmptyProgress(total: number): QuizProgress {
	return {
		total,
		correct: 0,
		improved: 0,
		incorrect: 0,
		unanswered: total,
		completionPercent: 0,
		questionCompletionPercent: 0,
		attendeeCount: 0,
		lastAttendedOn: null,
		questionProgress: {}
	};
}

function getTimestamp(value: Date | string | null | undefined): number | undefined {
	if (!value) {
		return undefined;
	}
	const oDataTimestamp = typeof value === "string" ? /^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/.exec(value) : null;
	const timestamp =
		value instanceof Date
			? value.getTime()
			: oDataTimestamp
				? Number(oDataTimestamp[1])
				: Date.parse(value);
	return Number.isFinite(timestamp) ? timestamp : undefined;
}

function getRequiredPercent(value: number | string | null | undefined): number {
	if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) {
		throw new Error("Usage field Percentage is required.");
	}
	const percent = Number(value);
	if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
		throw new Error("Usage field Percentage must be a percentage from 0 to 100.");
	}
	return percent;
}

function getUsageMetrics(usage: UsageRecord, quiz: Quiz): UsageMetrics {
	const total = quiz.Question_Count;
	if (total === null || !Number.isInteger(total) || total < 0) {
		throw new Error(`Quiz ${quiz.TestId} has an invalid question count.`);
	}
	const completionPercent = getRequiredPercent(usage.Percentage);
	if (!usage.to_Usage_Details) {
		throw new Error(`Usage details were not expanded for quiz ${quiz.TestId}.`);
	}

	const questionProgress = new Map<string, number>();
	for (const detail of usage.to_Usage_Details.results) {
		if (!detail.to_Usage_Questions) {
			throw new Error(`Usage question progress was not expanded for quiz ${quiz.TestId}.`);
		}
		for (const question of detail.to_Usage_Questions.results) {
			if (question.TestId !== quiz.TestId) {
				continue;
			}
			const value = Number(question.Progress);
			if (question.Progress === "" || !Number.isInteger(value) || value < 0 || value > 5) {
				throw new Error(
					`Invalid Usage progress "${question.Progress}" for question ${question.QuestionId}.`
				);
			}
			const existing = questionProgress.get(question.QuestionId);
			if (existing !== undefined && existing !== value) {
				throw new Error(`Conflicting Usage progress values for question ${question.QuestionId}.`);
			}
			questionProgress.set(question.QuestionId, value);
		}
	}
	if (questionProgress.size > total) {
		throw new Error(`Usage record ${usage.SyncId} has more questions than quiz ${quiz.TestId}.`);
	}

	const progressValues = [...questionProgress.values()];
	const correct = progressValues.filter((value) => value === 5).length;
	const improved = progressValues.filter((value) => value >= 2 && value <= 4).length;
	return {
		total,
		correct,
		improved,
		completionPercent,
		mastered: total > 0 && correct === total
	};
}

function compareAscending(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0;
}

function compareNewestQuiz(left: Quiz, right: Quiz): number {
	const dateDifference = compareAscending(formatUploadDate(right.UploadOn), formatUploadDate(left.UploadOn));
	if (dateDifference !== 0) {
		return dateDifference;
	}
	const timeDifference = (right.UploadAt?.ms ?? 0) - (left.UploadAt?.ms ?? 0);
	return timeDifference || compareAscending(left.Description, right.Description);
}

export default class UsageService {
	public constructor(
		private readonly model: ODataModel | null,
		private readonly quizService: QuizService
	) {}

	public async getWelcomePageData(quizzes: Quiz[]): Promise<WelcomePageData> {
		const currentUser = await this.quizService.getCurrentUser();
		const usages = await this.readCollection<UsageRecord>("/Usage", {
			urlParameters: {
				$select: "SyncId,SyncBy,TestId,UploadOn,UploadAt,Percentage,LastOn,to_Usage_Details",
				$expand: "to_Usage_Details,to_Usage_Details/to_Usage_Questions"
			}
		});
		return UsageService.buildWelcomePageData(quizzes, usages, currentUser);
	}

	public static buildWelcomePageData(
		quizzes: Quiz[],
		usages: UsageRecord[],
		currentUser: string
	): WelcomePageData {
		const availableQuizzes = new Map<string, Quiz>();
		for (const quiz of quizzes) {
			const identity = getQuizIdentity(quiz);
			if (!identity) {
				throw new Error(`Quiz ${quiz.TestId} is missing the upload date or time required to match Usage.`);
			}
			availableQuizzes.set(identity, quiz);
		}

		const latestUsageByUserAndQuiz = new Map<string, UsageRecord>();
		for (const usage of usages) {
			const identity = getQuizIdentity(usage);
			if (!identity) {
				throw new Error(`Usage record ${usage.SyncId} is missing the quiz upload date or time.`);
			}
			if (!usage.SyncBy) {
				throw new Error(`Usage record ${usage.SyncId} is missing the user identifier.`);
			}

			const key = `${usage.SyncBy}\u0000${identity}`;
			const existing = latestUsageByUserAndQuiz.get(key);
			const usageTime = getTimestamp(usage.LastOn);
			const existingTime = getTimestamp(existing?.LastOn);
			if (!existing || (usageTime !== undefined && (existingTime === undefined || usageTime > existingTime))) {
				latestUsageByUserAndQuiz.set(key, usage);
			}
		}

		const userQuizRecords = [...latestUsageByUserAndQuiz.values()];
		const currentUserRecords = userQuizRecords.filter((usage) => usage.SyncBy === currentUser);
		const availableCurrentUserRecords = currentUserRecords.filter((usage) =>
			availableQuizzes.has(getQuizIdentity(usage))
		);
		const progressSummary = {mastered: 0, completed: 0, needsPractice: 0};
		const achievements: WelcomeAchievements = {
			completedQuiz: false,
			masteredQuiz: false,
			publishedQuiz: quizzes.some((quiz) => quiz.UploadBy === currentUser && quiz.Published === "X")
		};
		const metricsByUsage = new Map<UsageRecord, UsageMetrics>();

		for (const usage of userQuizRecords) {
			const quiz = availableQuizzes.get(getQuizIdentity(usage));
			if (quiz) {
				metricsByUsage.set(usage, getUsageMetrics(usage, quiz));
			}
		}

		for (const usage of availableCurrentUserRecords) {
			const metrics = metricsByUsage.get(usage);
			if (!metrics) {
				throw new Error(`Usage record ${usage.SyncId} has no matching available quiz.`);
			}
			achievements.completedQuiz ||= metrics.completionPercent >= 80;
			achievements.masteredQuiz ||= metrics.mastered;
			if (metrics.mastered) {
				progressSummary.mastered += 1;
			} else if (metrics.completionPercent >= 80) {
				progressSummary.completed += 1;
			} else if (metrics.completionPercent >= 25 && metrics.completionPercent < 80) {
				progressSummary.needsPractice += 1;
			}
		}

		const continueLearning: WelcomeQuiz[] = [];
		const notMasteredQuizzes: WelcomeQuiz[] = [];
		for (const usage of availableCurrentUserRecords) {
			const metrics = metricsByUsage.get(usage);
			if (!metrics) {
				throw new Error(`Usage record ${usage.SyncId} has no matching available quiz.`);
			}
			const completedQuestions = metrics.correct + metrics.improved;
			const percent = metrics.completionPercent;
			const quiz = availableQuizzes.get(getQuizIdentity(usage));
			if (!quiz) {
				continue;
			}
			const welcomeQuiz = {
				...quiz,
				completionPercent: percent,
				completedQuestions,
				masteredQuestions: metrics.correct,
				lastAttendedOn: usage.LastOn
			};
			if (metrics.completionPercent < 100) {
				continueLearning.push(welcomeQuiz);
			} else if (!metrics.mastered) {
				notMasteredQuizzes.push(welcomeQuiz);
			}
		}
		const sortAndLimit = (items: WelcomeQuiz[]): void => {
			items.sort((left, right) => {
				const leftTime = getTimestamp(left.lastAttendedOn);
				const rightTime = getTimestamp(right.lastAttendedOn);
				if (leftTime !== undefined && rightTime !== undefined && leftTime !== rightTime) {
					return rightTime - leftTime;
				}
				if (leftTime !== undefined && rightTime === undefined) {
					return -1;
				}
				if (leftTime === undefined && rightTime !== undefined) {
					return 1;
				}
				return compareAscending(left.Description, right.Description);
			});
			items.splice(5);
		};
		sortAndLimit(continueLearning);
		sortAndLimit(notMasteredQuizzes);

		const attendeesByQuiz = new Map<string, Set<string>>();
		const availableIdentities = new Set(quizzes.map((quiz) => getQuizIdentity(quiz)));
		for (const usage of userQuizRecords) {
			const identity = getQuizIdentity(usage);
			if (!availableIdentities.has(identity)) {
				continue;
			}
			const attendees = attendeesByQuiz.get(identity) ?? new Set<string>();
			attendees.add(usage.SyncBy);
			attendeesByQuiz.set(identity, attendees);
		}

		const quizzesWithAttendees = quizzes.map((quiz) => ({
				...quiz,
				completionPercent: 0,
				attendeeCount: attendeesByQuiz.get(getQuizIdentity(quiz))?.size ?? 0
		}));
		const trendingQuizzes = quizzesWithAttendees
				.filter((quiz) => (quiz.attendeeCount ?? 0) > 1)
			.sort(
				(left, right) =>
					(right.attendeeCount ?? 0) - (left.attendeeCount ?? 0) ||
					compareAscending(left.Description, right.Description)
			)
			.slice(0, 5);

		const recentlyAddedQuizzes = [...quizzesWithAttendees].sort(compareNewestQuiz).slice(0, 5);

		const players = new Map<string, Omit<BestPlayerSummary, "Rank">>();
		for (const usage of userQuizRecords) {
			if (!availableIdentities.has(getQuizIdentity(usage))) {
				continue;
			}
			const metrics = metricsByUsage.get(usage);
			if (!metrics) {
				throw new Error(`Usage record ${usage.SyncId} has no matching available quiz.`);
			}

			const player = players.get(usage.SyncBy) ?? {SyncBy: usage.SyncBy, Mastered: 0, Completed: 0};
			if (metrics.mastered) {
				player.Mastered += 1;
			} else if (metrics.completionPercent >= 80) {
				player.Completed += 1;
			}
			players.set(usage.SyncBy, player);
		}

		const bestPlayers = [...players.values()]
			.sort(
				(left, right) =>
					right.Mastered - left.Mastered ||
					right.Completed - left.Completed ||
					compareAscending(left.SyncBy, right.SyncBy)
			)
			.slice(0, 4)
			.map((player, index) => ({...player, Rank: index + 1}));

		return {
			progressSummary,
			achievements,
			continueLearning,
			notMasteredQuizzes,
			trendingQuizzes,
			recentlyAddedQuizzes,
			bestPlayers
		};
	}

	public async getProgressForQuizzes(quizzes: Quiz[]): Promise<Record<string, QuizProgress>> {
		const currentUser = await this.quizService.getCurrentUser();
		const usages = await this.readCollection<UsageRecord>("/Usage", {
			urlParameters: {
				$expand: "to_Usage_Details,to_Usage_Details/to_Usage_Questions"
			}
		});
		return UsageService.buildProgressForQuizzes(quizzes, usages, currentUser);
	}

	public static buildProgressForQuizzes(
		quizzes: Quiz[],
		usages: UsageRecord[],
		currentUser: string
	): Record<string, QuizProgress> {
		const result: Record<string, QuizProgress> = {};

		for (const quiz of quizzes) {
			const identity = getQuizIdentity(quiz);
			if (!identity) {
				throw new Error(`Quiz ${quiz.TestId} is missing the upload date or time required to match Usage.`);
			}
			const progress = createEmptyProgress(Math.max(0, quiz.Question_Count ?? 0));

			const questionProgress: Record<string, number> = {};
			const attendees = new Set<string>();
			let lastAttendedOn: Date | string | null = null;
			let lastAttendedTimestamp: number | undefined;
			for (const usage of usages) {
				if (getQuizIdentity(usage) !== identity) {
					continue;
				}
				attendees.add(usage.SyncBy);
				const usageTimestamp = getTimestamp(usage.LastOn);
				if (
					usageTimestamp !== undefined &&
					(lastAttendedTimestamp === undefined || usageTimestamp > lastAttendedTimestamp)
				) {
					lastAttendedTimestamp = usageTimestamp;
					lastAttendedOn = usage.LastOn;
				}
				if (usage.SyncBy !== currentUser) {
					continue;
				}
				progress.completionPercent = getRequiredPercent(usage.Percentage);

				if (!usage.to_Usage_Details) {
					throw new Error(`Usage details were not expanded for quiz ${quiz.TestId}.`);
				}
				for (const detail of usage.to_Usage_Details.results) {
					if (!detail.to_Usage_Questions) {
						throw new Error(`Usage question progress was not expanded for quiz ${quiz.TestId}.`);
					}
					for (const question of detail.to_Usage_Questions.results) {
						if (question.TestId !== quiz.TestId) {
							continue;
						}
						const value = Number(question.Progress);
						if (
							question.Progress === "" ||
							!Number.isInteger(value) ||
							value < 0 ||
							value > 5
						) {
							throw new Error(
								`Invalid Usage progress "${question.Progress}" for question ${question.QuestionId}.`
							);
						}

						const questionKey = `${question.TestId}\u0000${question.QuestionId}`;
						const existing = questionProgress[questionKey];
						if (existing !== undefined && existing !== value) {
							throw new Error(
								`Conflicting Usage progress values for question ${question.QuestionId}.`
							);
						}
						questionProgress[questionKey] = value;
					}
				}
			}

			progress.attendeeCount = attendees.size;
			progress.lastAttendedOn = lastAttendedOn;
			progress.questionProgress = questionProgress;
			progress.correct = Object.values(questionProgress).filter((value) => value === 5).length;
			progress.improved = Object.values(questionProgress).filter((value) => value >= 2 && value <= 4).length;
			progress.incorrect = Object.values(questionProgress).filter((value) => value === 1).length;
			progress.unanswered = Math.max(
				0,
				progress.total - progress.correct - progress.improved - progress.incorrect
			);
			progress.questionCompletionPercent =
				progress.total > 0
					? Math.round(((progress.correct + progress.improved) / progress.total) * 100)
					: 0;
			result[identity] = progress;
		}

		return result;
	}

	private async readCollection<T>(
		path: string,
		parameters: {
			filters?: Filter[];
			urlParameters?: Record<string, string>;
		} = {}
	): Promise<T[]> {
		if (!this.model) {
			throw new Error("This operation requires the live Usage OData service.");
		}
		await this.model.metadataLoaded(true);
		return new Promise((resolve, reject) => {
			this.model.read(path, {
				...parameters,
				success: (data: object) => resolve((data as ODataCollection<T>).results),
				error: (error: ODataError) => {
					const message = error.message ?? error.response?.statusText;
					reject(new Error(message ?? "Usage service request failed."));
				}
			});
		});
	}
}
