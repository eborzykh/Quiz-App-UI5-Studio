import Filter from "sap/ui/model/Filter";
import FilterOperator from "sap/ui/model/FilterOperator";
import Sorter from "sap/ui/model/Sorter";

function compareNullableNumbersDescending(left: unknown, right: unknown): number {
	const leftNumber = Number(left);
	const rightNumber = Number(right);
	const leftIsNumber = Number.isFinite(leftNumber);
	const rightIsNumber = Number.isFinite(rightNumber);
	if (!leftIsNumber || !rightIsNumber) {
		return leftIsNumber ? -1 : rightIsNumber ? 1 : 0;
	}
	return rightNumber - leftNumber;
}

function compareNullableDatesDescending(left: unknown, right: unknown): number {
	const leftDate = typeof left === "string" || left instanceof Date ? Date.parse(String(left)) : NaN;
	const rightDate = typeof right === "string" || right instanceof Date ? Date.parse(String(right)) : NaN;
	const leftIsDate = Number.isFinite(leftDate);
	const rightIsDate = Number.isFinite(rightDate);
	if (!leftIsDate || !rightIsDate) {
		return leftIsDate ? -1 : rightIsDate ? 1 : 0;
	}
	return rightDate - leftDate;
}

export function getQuizListFiltersAndSorter(
	searchQuery: string,
	uploadedByFilter: string,
	sortKey: string
): {filters: Filter[]; sorter: Sorter} {
	const filters: Filter[] = [];
	const query = searchQuery.trim();
	if (query) {
		filters.push(new Filter("Description", FilterOperator.Contains, query));
	}
	if (uploadedByFilter !== "all") {
		filters.push(new Filter("UploadBy", FilterOperator.EQ, uploadedByFilter));
	}
	const sorters: Record<string, Sorter> = {
		name: new Sorter("Description", false),
		recent: new Sorter("UploadOn", true),
		played: new Sorter("attendeeCount", false, false, compareNullableNumbersDescending),
		attended: new Sorter("lastAttendedOn", false, false, compareNullableDatesDescending),
		progressed: new Sorter("completionPercent", false, false, compareNullableNumbersDescending)
	};
	return {
		filters,
		sorter: sorters[sortKey] ?? sorters.recent
	};
}
