import type {QuizPart, QuizQuestion} from "../service/QuizService";

export interface DetailsPartViewModel extends QuizPart {
	selected: boolean;
	questionCount: number;
}

export function buildDetailsParts(parts: QuizPart[], questions: QuizQuestion[]): DetailsPartViewModel[] {
	const questionCounts = new Map<string, number>();
	for (const question of questions) {
		if (question.PartId && question.PartId !== "0") {
			questionCounts.set(question.PartId, (questionCounts.get(question.PartId) ?? 0) + 1);
		}
	}
	return parts.map((part) => ({
		...part,
		selected: true,
		questionCount: questionCounts.get(part.PartId) ?? 0
	}));
}
