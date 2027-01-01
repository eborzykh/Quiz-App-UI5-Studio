import type {Quiz} from "../service/QuizService";
import {getQuizIdentity, type QuizProgress} from "../service/UsageService";

export interface QuizListViewModel extends Quiz {
	completionPercent: number;
	completionLabel: string;
	attendeeCount: number;
	lastAttendedOn: Date | string | null;
}

export function buildPublisherOptions(
	quizzes: Quiz[],
	allLabel: string,
	currentUser: string,
	currentUserLabel: string
): {key: string; text: string}[] {
	const options = [
		{key: "all", text: allLabel},
		{key: currentUser, text: currentUserLabel}
	];
	const knownUploaders = new Set<string>([currentUser]);
	for (const quiz of quizzes) {
		if (quiz.UploadBy && !knownUploaders.has(quiz.UploadBy)) {
			knownUploaders.add(quiz.UploadBy);
			options.push({
				key: quiz.UploadBy,
				text: quiz.Upload_By_Name || quiz.UploadBy
			});
		}
	}
	return options;
}

export function buildQuizListViewModels(
	quizzes: Quiz[],
	progressByQuiz: Record<string, QuizProgress>,
	completionLabel: (percent: number) => string
): QuizListViewModel[] {
	return quizzes.map((quiz) => {
		const progress = progressByQuiz[getQuizIdentity(quiz)];
		return {
			...quiz,
			completionPercent: progress.completionPercent,
			completionLabel: completionLabel(progress.completionPercent),
			attendeeCount: progress.attendeeCount,
			lastAttendedOn: progress.lastAttendedOn
		};
	});
}
