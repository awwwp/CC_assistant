export interface DailyMealFood {
  calories: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
}

export interface DailyMealItem {
  id: number;
  quantity: number;
  is_consumed: boolean;
  food: DailyMealFood;
}

export interface DailyPlan {
  date: string;
  items: DailyMealItem[];
}
