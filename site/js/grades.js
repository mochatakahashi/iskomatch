// Grade scales used in the Philippines, and how IskoMatch compares a student's grade with
// a scholarship's grade rule.
//
// Schools use different scales: 1.0 to 5.0 (1.0 is best, 3.0 passes), percentages (75 to
// 100), and some use a 4.0 scale (4.0 is best). When the student's scale and the rule's
// scale are the same, the comparison is exact. When they differ, IskoMatch converts both
// to percentages with a common table, says so, and sends close cases to "check with your
// school" instead of guessing.

/**
 * Grade scales, conversions and the grade rule check.
 */
export class Grades {
  static SCALES = {
    "1to5": {label: "1.0 to 5.0 (1.0 is highest)", name: "GWA", lowest: 1, highest: 5, higherIsBetter: false},
    "percent": {label: "Percentage (75 to 100)", name: "general average", lowest: 50, highest: 100, higherIsBetter: true},
    "4pt": {label: "4.0 scale (4.0 is highest)", name: "GPA", lowest: 0, highest: 4, higherIsBetter: true},
  };

  /**
   * A common 1.0 to 5.0 table: each grade and the percentages it covers. Schools differ,
   * so a converted result always carries a note.
   */
  static ONE_TO_FIVE_TABLE = [
    [1.00, 97, 100],
    [1.25, 94, 96],
    [1.50, 91, 93],
    [1.75, 88, 90],
    [2.00, 85, 87],
    [2.25, 82, 84],
    [2.50, 79, 81],
    [2.75, 76, 78],
    [3.00, 75, 75],
  ];

  /**
   * A common 4.0 table, as some private universities use it.
   */
  static FOUR_POINT_TABLE = [
    [4.0, 97, 100],
    [3.5, 93, 96],
    [3.0, 89, 92],
    [2.5, 85, 88],
    [2.0, 80, 84],
    [1.5, 75, 79],
    [1.0, 70, 74],
  ];

  /**
   * How far below a rule still counts as "almost", in each scale's own units.
   */
  static NEAR_MISS = {"1to5": 0.25, "percent": 3, "4pt": 0.25};

  /**
   * Check that a grade fits its scale.
   *
   * :param scale: The scale id.
   * :param value: The grade.
   * :return: An error message, or "" when the grade is valid.
   */
  static validate(scale, value) {
    const info = Grades.SCALES[scale];
    if (!info) {
      return "Choose your school's grading scale.";
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return "Enter your grade as a number.";
    }
    if (value < info.lowest || value > info.highest) {
      return `On the ${info.label} scale, a grade is between ${info.lowest} and ${info.highest}.`;
    }
    return "";
  }

  /**
   * Format a grade for people.
   *
   * :param scale: The scale id.
   * :param value: The grade.
   * :return: The grade as text, such as "1.75" or "88%".
   */
  static format(scale, value) {
    if (scale === "percent") {
      return `${Number.isInteger(value) ? value : value.toFixed(2)}%`;
    }
    return value.toFixed(2);
  }

  /**
   * Describe a grade rule in words.
   *
   * :param rule: The rule, such as {scale: "1to5", max: 2.0}.
   * :return: The rule as text, such as "a GWA of 2.00 or better".
   */
  static describeRule(rule) {
    if (rule.scale === "1to5") {
      return `a GWA of ${rule.max.toFixed(2)} or better (1.0 to 5.0 scale)`;
    }
    if (rule.scale === "4pt") {
      return `a GPA of ${rule.min.toFixed(2)} or higher (4.0 scale)`;
    }
    return `a general average of ${Grades.format("percent", rule.min)} or higher`;
  }

  /**
   * Convert a grade to the percentages it stands for, using the common tables.
   *
   * :param scale: The scale id.
   * :param value: The grade.
   * :return: {low, high}, the lowest and highest percentage it may stand for.
   */
  static toPercentRange(scale, value) {
    if (scale === "percent") {
      return {low: value, high: value};
    }
    const table = scale === "1to5" ? Grades.ONE_TO_FIVE_TABLE : Grades.FOUR_POINT_TABLE;
    const better = scale === "1to5"
      ? (a, b) => a < b
      : (a, b) => a > b;
    // Past the best or worst entry, use that entry.
    if (!better(table[0][0], value)) {
      return {low: table[0][1], high: table[0][2]};
    }
    const last = table[table.length - 1];
    if (!better(value, last[0])) {
      return value === last[0] ? {low: last[1], high: last[2]} : {low: 0, high: last[1] - 1};
    }
    // Between two entries: the range runs from the lower entry's floor to the higher's top.
    for (let i = 0; i < table.length - 1; i += 1) {
      const upper = table[i];
      const lower = table[i + 1];
      if (value === upper[0]) {
        return {low: upper[1], high: upper[2]};
      }
      if (better(value, lower[0])) {
        return {low: lower[1], high: upper[2]};
      }
    }
    return {low: last[1], high: last[2]};
  }

  /**
   * Return the lowest percentage that meets a rule.
   *
   * :param rule: The grade rule.
   * :return: The percentage.
   */
  static ruleFloorPercent(rule) {
    if (rule.scale === "percent") {
      return rule.min;
    }
    const value = rule.scale === "1to5" ? rule.max : rule.min;
    return Grades.toPercentRange(rule.scale, value).low;
  }

  /**
   * Compare a student's grade with a rule.
   *
   * :param scale: The student's scale id.
   * :param value: The student's grade.
   * :param rule: The scholarship's rule, such as {scale: "percent", min: 85}.
   * :return: {status, converted}. status is "pass", "almost", "fail" or "uncertain".
   *   converted is true when the scales differ and the common table was used.
   */
  static compare(scale, value, rule) {
    if (scale === rule.scale) {
      return {status: Grades.compareSameScale(scale, value, rule), converted: false};
    }
    const student = Grades.toPercentRange(scale, value);
    const floor = Grades.ruleFloorPercent(rule);
    const near = Grades.NEAR_MISS.percent;
    let status = "uncertain";
    if (student.low >= floor) {
      status = "pass";
    } else if (student.high < floor - near) {
      status = "fail";
    } else if (student.high < floor) {
      status = "almost";
    }
    return {status: status, converted: true};
  }

  /**
   * Compare a grade with a rule on the same scale.
   *
   * :param scale: The shared scale id.
   * :param value: The student's grade.
   * :param rule: The rule.
   * :return: "pass", "almost" or "fail".
   */
  static compareSameScale(scale, value, rule) {
    // How far the student is from the rule, in the scale's units; 0 or less meets it.
    // A tiny tolerance keeps 2.0 from failing a 2.0 rule through rounding.
    const gap = scale === "1to5" ? value - rule.max : rule.min - value;
    if (gap <= 1e-9) {
      return "pass";
    }
    if (gap <= Grades.NEAR_MISS[scale] + 1e-9) {
      return "almost";
    }
    return "fail";
  }
}
