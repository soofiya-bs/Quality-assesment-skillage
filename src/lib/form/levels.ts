/**
 * Every question of the paper "Feedback Quality Record", level by level, in the
 * paper's order and wording. Every question is required (see `mandatory` below); a
 * question that only applies after a certain answer (showIf) is required only when shown.
 */
import type { Answers, BatchLists, FormSettings, Level, LevelId, Question, ResolvedLevel, ResolvedQuestion, ResolvedSection, SingleQ } from "./types";
import { BATCH_LIST_KEYS } from "./types";

export const DEFAULT_FACULTY = [
  "Sajeer Sir",
  "Luthufulla Sir",
  "Fahmiya Mam",
  "Shahana Mam",
  "Amrutha Mam",
  "Hiba Mam",
  "Imthisha Mam",
  "Shamna Mam",
  "Dilfa Mam",
  "Anshid Sir",
  "Rijas Sir",
  "Sahal Sir",
  "Soofiya Mam",
];

export const DEFAULT_SUBJECTS = ["Subject 1", "Subject 2", "Subject 3", "Subject 4", "Subject 5"];

/** Progress Level activities (attended, skills table, most helpful). The admin can add, rename and reorder them. */
export const DEFAULT_ACTIVITIES = ["Activity Hours", "Circle Time", "Insight Hours", "Guest Talk", "Student Teacher", "Group Activities"];

/** Final Level activities & programmes table. */
export const DEFAULT_FINAL_ACTIVITIES = [
  "Activity Hours",
  "Expert Talk",
  "Business Presentation",
  "Mock Interview",
  "Book Talk Event",
  "Internship",
  "Cultural Program",
];

const S1_5 = [1, 2, 3, 4, 5];
const POOR_TO_EXCELLENT = ["Very Poor", "Poor", "Neutral", "Good", "Excellent"];

const CLASSROOM_ROWS = [
  "Seating arrangements",
  "Cleanliness",
  "Electric Connectivity",
  "Internet Connectivity",
  "Device availability",
];

export const FACULTY_MATRIX_COLUMNS = [
  "Teaching",
  "Communication",
  "Approachability",
  "Classroom Behaviour",
  "Outside-Class Behaviour",
  "Student Support & Encouragement",
];

const FACULTY_MATRIX_LABEL =
  "Please rate each faculty member based on your experience with their teaching, communication, behaviour and support both inside and outside the classroom.";

const PREPARED = ["Not Prepared", "Slightly Prepared", "Moderately Prepared", "Well Prepared", "Very Well Prepared"];

function classroom(prefix: string): Question[] {
  return [
    {
      id: `${prefix}_class`,
      no: "1",
      type: "grid",
      label: "How would you evaluate the following aspects of your classroom environment?",
      rowHeader: "Aspects",
      rows: CLASSROOM_ROWS,
      required: true,
    },
    {
      id: `${prefix}_class_difficulties`,
      no: "2",
      type: "text",
      label:
        "Have you experienced any difficulties with the classroom environment that affected your comfort during sessions? Describe them.",
    },
  ];
}

const PAPER_LEVELS: Level[] = [
  // ───────────────────────────── INITIAL ─────────────────────────────
  {
    id: "initial",
    title: "Feedback Quality Check | Initial Level",
    short: "Initial Level",
    sections: [
      {
        title: "Pre-Admission Experiences",
        questions: [
          {
            id: "i_source",
            no: "1",
            type: "single",
            label: "Through which source did you first hear about Skillage Academy?",
            options: ["Social Media", "Friends or Family", "Online Search", "Advertisements", "Website"],
            other: "Other",
            required: true,
          },
          {
            id: "i_counsellor",
            no: "2",
            type: "grid",
            label: "How would you rate your experience with the academic counsellor during admission?",
            rowHeader: "Aspects",
            rows: ["Course details", "Course fees", "Course syllabus", "Learning outcomes"],
            nameField: { label: "Academic Counsellor Name" },
            required: true,
          },
        ],
      },
      {
        title: "Life Lab Programme",
        questions: [
          {
            id: "i_lifelab",
            no: "1",
            type: "single",
            label: "Have you attended the Life Lab programme?",
            options: ["Yes", "No"],
            required: true,
          },
          {
            id: "i_lifelab_dev",
            no: "2",
            type: "grid",
            label:
              "How would you describe your overall experience, and to what extent did the programme help you improve?",
            rowHeader: "Areas of Development",
            rows: [
              "Confidence",
              "Overcoming stage fear",
              "Reducing shyness",
              "Communication skills",
              "Interaction skills",
              "Emotional well-being",
              "Positive attitude and mindset",
              "Self-belief",
            ],
            required: true,
            showIf: { q: "i_lifelab", equals: "Yes" },
          },
          {
            id: "i_lifelab_experience",
            type: "text",
            label: "Share your Experience",
            showIf: { q: "i_lifelab", equals: "Yes" },
          },
          {
            id: "i_lifelab_expectations",
            no: "3",
            type: "text",
            label:
              "Before attending the Life Lab programme, what were your expectations, and how would you describe your experience after completing it?",
            lines: 5,
            showIf: { q: "i_lifelab", equals: "Yes" },
          },
        ],
      },
      {
        title: "Edusap Account Access and Technical Support",
        questions: [
          {
            id: "i_edusap_access",
            no: "1",
            type: "single",
            label: "Have you received access to your Edusap account?",
            options: ["Yes", "No", "Received access after a delay."],
            required: true,
          },
          {
            id: "i_edusap_issues",
            no: "2",
            type: "multi",
            label: "Have you experienced any of the following issues while using Edusap?",
            hint: "Select all that apply.",
            options: [
              "Login difficulties",
              "Loading problems",
              "Missing files or materials",
              "Download failures",
              "Other technical issues",
              "No technical issues experienced.",
            ],
            exclusive: ["No technical issues experienced."],
            required: true,
          },
        ],
      },
      { title: "Classroom Environment", questions: classroom("i") },
      {
        title: "Faculty and Staff Interaction",
        questions: [
          {
            id: "i_faculty",
            no: "1",
            type: "grid",
            label: "How would you rate your overall interactions with faculty and staff?",
            rowHeader: "Aspects",
            rows: [
              "Professional behaviour",
              "Approachability",
              "Willingness to provide support",
              "Communication with students",
              "Positive Connection",
            ],
            nameField: { label: "Faculty Name", source: "faculty" },
            required: true,
          },
          {
            id: "i_faculty_impact",
            no: "2",
            type: "names",
            label: "Which faculty member has made the most positive impact on your learning experience, and why?",
            itemLabel: "Faculty",
            count: 3,
            source: "faculty",
          },
          { id: "i_faculty_impact_reason", type: "text", label: "Reason" },
          {
            id: "i_faculty_interaction",
            no: "3",
            type: "text",
            label:
              "Can you describe any interaction with faculty members or staff that positively or negatively influenced your experience at the institute?",
          },
        ],
      },
      {
        title: "Suggestions",
        questions: [
          {
            id: "i_suggestions",
            type: "text",
            label:
              "What suggestions or improvements would you like to recommend to the academy regarding the admission process, academic sessions, student support, facilities or overall learning experience?",
            lines: 5,
          },
        ],
      },
      {
        title: "Commitment",
        questions: [
          {
            id: "i_pledge",
            type: "pledge",
            label: "Commitment",
            text: "I am ready to learn, explore new opportunities, and develop my skills throughout my journey at Skillage Academy. I will actively participate in activities, take on challenges, and work towards becoming a better version of myself.",
            required: true,
          },
        ],
      },
    ],
  },

  // ───────────────────────────── PROGRESS ─────────────────────────────
  {
    id: "progress",
    title: "Feedback Quality Check | Progress Level",
    short: "Progress Level",
    sections: [
      {
        title: "Academic Progress & Syllabus Delivery",
        questions: [
          {
            id: "p_syllabus",
            no: "1",
            type: "grid",
            label: "How would you rate the syllabus coverage of each subject so far?",
            rowHeader: "Subjects",
            rows: "subjects",
            required: true,
          },
          { id: "p_syllabus_experience", type: "text", label: "Share your Experience" },
          {
            id: "p_schedule",
            no: "2",
            type: "single",
            label:
              "Are the academic sessions being conducted according to the planned schedule, and are the topics being covered as communicated?",
            options: [
              "Yes, sessions and topics are progressing as planned.",
              "Sessions are regular, but some topics are pending.",
              "Sessions are frequently delayed or rescheduled.",
              "Both scheduling and syllabus coverage have been affected.",
            ],
            required: true,
          },
          { id: "p_schedule_reason", type: "text", label: "Please specify your reason", lines: 2 },
          {
            id: "p_difficulties",
            no: "3",
            type: "text",
            label:
              "Have you experienced any difficulties understanding the topics covered so far due to teaching pace, insufficient explanation or lack of clarification? If yes, identify the difficulties and explain how they have affected your learning.",
          },
        ],
      },
      {
        title: "Activities, Programmes & Skill Development",
        questions: [
          {
            id: "p_attended",
            no: "1",
            type: "multi",
            label: "Which of the following activities or programmes have you attended during the past months?",
            hint: "Select all that apply.",
            options: DEFAULT_ACTIVITIES,
            optionsFrom: "activities",
            other: "Other programmes (please specify)",
            required: true,
          },
          {
            id: "p_skills",
            no: "2",
            type: "matrix",
            label:
              "To what extent have the activities and programmes you attended contributed to improving the following skills?",
            hint: "Rate each out of 5.",
            rowHeader: "Activity",
            rows: "activities",
            columns: ["Communication", "Presentation", "Confidence", "Teamwork", "Leadership"],
            skipLabel: "Did not attend",
            required: true,
          },
          {
            id: "p_most",
            no: "3",
            type: "single",
            label:
              "Among the activities you have attended, which one has contributed the most to your personal and professional skill development? Select the activity and explain what improvements you have noticed in yourself.",
            options: DEFAULT_ACTIVITIES,
            optionsFrom: "activities",
            required: true,
          },
          { id: "p_most_reason", type: "text", label: "Reason / Improvements noticed" },
          {
            id: "p_least",
            no: "4",
            type: "text",
            label:
              "Which of the activities you attended has contributed the least to your skill development? Explain why you feel the activity has not provided the expected improvement or impact.",
            lines: 5,
          },
          {
            id: "p_compared",
            no: "5",
            type: "text",
            label:
              "Compared to when you joined, how much have your communication, presentation, confidence, and interpersonal skills improved? Mention specific changes you've noticed.",
          },
          {
            id: "p_activity_suggestions",
            no: "6",
            type: "text",
            label:
              "What improvements would you suggest to make the academy's activities and programmes more effective in developing your personal and professional skills?",
          },
        ],
      },
      {
        title: "Mock Interview & Career Preparation",
        questions: [
          {
            id: "p_mock_org",
            no: "1",
            type: "single",
            display: "scale",
            label:
              "How would you rate the overall organisation of the mock interview, including scheduling, interviewer preparation, interview process and feedback?",
            options: POOR_TO_EXCELLENT,
            scores: S1_5,
            required: true,
          },
          {
            id: "p_mock_skills",
            no: "2",
            type: "grid",
            label:
              "How much has participating in mock interviews improved your confidence, communication and ability to answer interview questions?",
            rowHeader: "Skill",
            rows: ["Interview confidence", "Communication", "Answering interview questions", "Professional presentation"],
            required: true,
          },
          {
            id: "p_interviewers",
            no: "3",
            type: "names",
            label: "Which interviewers have conducted your mock interviews so far?",
            count: 3,
          },
          {
            id: "p_interviewer_feedback",
            no: "4",
            type: "text",
            label:
              "How helpful was the interviewers' feedback in identifying what you did well and what you needed to improve? How did it help you perform better in your next mock interview?",
          },
        ],
      },
      {
        title: "Faculty Performance & Academic Support",
        questions: [
          {
            id: "p_fac_overall",
            no: "1",
            type: "single",
            label: "How would you rate the faculty's overall performance and academic support?",
            options: ["Excellent", "Good", "Neutral", "Poor", "Very Poor"],
            scores: [5, 4, 3, 2, 1],
            required: true,
          },
          {
            id: "p_fac_assist",
            no: "2",
            type: "single",
            label:
              "When you approach faculty with academic doubts or require additional support, how consistently do you receive proper assistance?",
            options: [
              "Always receive timely assistance.",
              "Usually receive assistance, with occasional delays.",
              "Sometimes receive assistance after repeated follow-ups.",
              "Frequently experience unresolved doubts or insufficient support.",
              "Have not approached faculty for additional support.",
            ],
            scores: [4, 3, 2, 1, null],
            required: true,
          },
          {
            id: "p_fac_difficulties",
            no: "3",
            type: "text",
            label:
              "Have you experienced any difficulties with faculty communication, behaviour, availability or support, either inside or outside the classroom? If yes, describe the situation and how it affected your learning experience.",
            lines: 5,
          },
          {
            id: "p_fac_matrix",
            no: "4",
            type: "matrix",
            label: FACULTY_MATRIX_LABEL,
            hint: "Rate each out of 5. Skip anyone who has not taught you.",
            rowHeader: "Faculty Name",
            rows: "faculty",
            columns: FACULTY_MATRIX_COLUMNS,
            skipLabel: "Has not taught me",
            required: true,
          },
        ],
      },
      {
        title: "Classroom Environment",
        questions: [
          ...classroom("p"),
          {
            id: "p_improvements",
            no: "3",
            type: "text",
            label:
              "Based on your experience over the past three months, what specific improvements would you recommend regarding academic delivery, faculty support, activities, programmes, facilities or student services?",
            lines: 5,
          },
          {
            id: "p_suggestions",
            no: "4",
            type: "text",
            label: "What suggestions would you like to share to improve your overall learning experience at the academy?",
            lines: 5,
          },
        ],
      },
    ],
  },

  // ─────────────────────────── DEVELOPMENT ───────────────────────────
  {
    id: "development",
    title: "Feedback Quality Check | Development Level",
    short: "Development Level",
    sections: [
      {
        title: "Academic Development",
        questions: [
          {
            id: "d_academic",
            no: "1",
            type: "grid",
            label: "How would you evaluate your academic learning experience in the following areas?",
            rowHeader: "Aspects",
            rows: ["Clarity of syllabus and topics", "Appropriateness of teaching pace", "Understanding of subjects taught"],
            required: true,
          },
          {
            id: "d_practical",
            no: "2",
            type: "single",
            label:
              "How helpful are practical sessions and real-life examples in improving your understanding of the subjects?",
            options: ["Not Helpful", "Slightly Helpful", "Moderately Helpful", "Helpful", "Very Helpful"],
            scores: S1_5,
            required: true,
          },
          {
            id: "d_practical_describe",
            no: "3",
            type: "text",
            label:
              "Describe how practical sessions or real-life examples have supported your learning. Mention any areas where you feel more practical exposure is needed.",
          },
        ],
      },
      {
        title: "Learning Activities And Exposure",
        questions: [
          {
            id: "d_expert",
            no: "4",
            type: "single",
            label:
              "How effective have the Expert Talk sessions been in improving your knowledge and understanding of industry practices?",
            options: [
              "Not Effective",
              "Slightly Effective",
              "Moderately Effective",
              "Effective",
              "Very Effective",
              "Not Attended",
            ],
            scores: [1, 2, 3, 4, 5, null],
            required: true,
          },
          {
            id: "d_top_activities",
            no: "5",
            type: "multi",
            label: "Which of the following activities have contributed most to your learning and skill development?",
            hint: "Select up to two.",
            max: 2,
            options: [
              "Practical Sessions",
              "Presentation Activities",
              "Expert Talk Sessions",
              "Group Activities",
              "Mock Interviews",
            ],
            other: "Other",
            required: true,
          },
          {
            id: "d_activities_helped",
            no: "6",
            type: "text",
            label: "How have these activities helped you develop your skills or improve your learning experience?",
          },
          {
            id: "d_additional",
            no: "7",
            type: "text",
            label:
              "What additional activities or learning opportunities would you recommend to make the course more beneficial and engaging?",
          },
        ],
      },
      {
        title: "Faculty Effectiveness",
        questions: [
          {
            id: "d_fac",
            no: "1",
            type: "grid",
            label: "How would you evaluate the faculty members in the following areas?",
            rowHeader: "Aspects",
            rows: [
              "Approachability for doubts",
              "Encouraging student participation",
              "Making sessions interactive",
              "Using real-life examples",
            ],
            required: true,
          },
          {
            id: "d_fac_describe",
            no: "2",
            type: "text",
            label:
              "Describe any teaching approaches or faculty interactions that have positively influenced your learning. Mention any improvements you would suggest.",
            lines: 4,
          },
          {
            id: "d_fac_matrix",
            no: "3",
            type: "matrix",
            label: FACULTY_MATRIX_LABEL,
            hint: "Rate each out of 5. Skip anyone who has not taught you.",
            rowHeader: "Faculty Name",
            rows: "faculty",
            columns: FACULTY_MATRIX_COLUMNS,
            skipLabel: "Has not taught me",
            required: true,
          },
        ],
      },
      {
        title: "Personal And Professional Development",
        questions: [
          {
            id: "d_confidence",
            no: "1",
            type: "single",
            label: "Compared to when you first joined the course, how has your confidence developed?",
            options: [
              "Significantly Decreased",
              "Slightly Decreased",
              "Remained the Same",
              "Slightly Improved",
              "Significantly Improved",
            ],
            scores: S1_5,
            required: true,
          },
          {
            id: "d_prepared",
            no: "2",
            type: "single",
            label: "How would you evaluate your current preparedness for a professional workplace environment?",
            options: PREPARED,
            scores: S1_5,
            required: true,
          },
          {
            id: "d_skills",
            no: "3",
            type: "multi",
            label: "Which of the following skills have you noticed the most improvement in during your course?",
            hint: "Select up to three.",
            max: 3,
            options: [
              "Communication Skills",
              "Presentation and Public Speaking",
              "Confidence",
              "Teamwork and Collaboration",
              "Problem-Solving",
              "Professional Behaviour",
              "Time Management",
            ],
            other: "Other",
            required: true,
          },
          {
            id: "d_skills_describe",
            no: "4",
            type: "text",
            label:
              "Describe how your selected skills have improved and mention any experiences or activities that contributed to this development.",
          },
        ],
      },
      {
        title: "Suggestions And Improvements",
        questions: [
          {
            id: "d_growth",
            type: "text",
            label: "How would you describe your personal growth and overall happiness during your time at Skillage Academy so far?",
            lines: 6,
          },
          {
            id: "d_recommend",
            type: "text",
            label:
              "Based on your experience so far, what improvements would you recommend in the academic sessions, faculty support, learning activities or overall course structure to support your further development?",
            lines: 6,
          },
        ],
      },
    ],
  },

  // ───────────────────────────── FINAL ─────────────────────────────
  {
    id: "final",
    title: "Feedback Quality Check | Final Level",
    short: "Final Level",
    sections: [
      {
        title: "Facilities And Academic Quality",
        questions: [
          {
            id: "f_facilities",
            no: "1",
            type: "grid",
            label: "How would you evaluate the following facilities and infrastructure provided by the academy?",
            rowHeader: "Aspects",
            rows: [
              "Classroom facilities",
              "Seating arrangements",
              "Cleanliness and maintenance",
              "Digital equipment and resources",
            ],
            required: true,
          },
          {
            id: "f_env_suggest",
            no: "2",
            type: "text",
            label: "What improvements would you suggest to make the learning environment more comfortable and effective?",
          },
          {
            id: "f_teaching",
            no: "3",
            type: "grid",
            label: "How would you evaluate the teaching quality and support provided by faculty members throughout your course?",
            rowHeader: "Aspects",
            rows: ["Teaching quality", "Approachability for doubts", "Support and guidance", "Student–teacher interaction"],
            required: true,
          },
          {
            id: "f_teaching_approaches",
            no: "4",
            type: "text",
            label:
              "Which teaching approaches or faculty interactions contributed most to your learning? What changes would you recommend?",
            lines: 4,
          },
        ],
      },
      {
        title: "Activities And Academic Exposure",
        questions: [
          {
            id: "f_activities",
            no: "1",
            type: "grid",
            label: "How would you evaluate the following activities and programmes conducted during your course journey?",
            rowHeader: "Activities / Programmes",
            rows: "finalActivities",
            naLabel: "Not attended",
            required: true,
          },
          {
            id: "f_dev_contrib",
            no: "2",
            type: "text",
            label: "How have the academic activities and programmes contributed to your personal and professional development?",
            hint: "Mention how they helped you improve your presentation skills, interview confidence, communication or overcome stage fear and hesitation.",
          },
          {
            id: "f_greatest",
            no: "3",
            type: "text",
            label: "Which activity or programme had the greatest impact on your development, and what made it particularly valuable?",
          },
          {
            id: "f_future_activities",
            no: "4",
            type: "text",
            label: "What additional activities or changes would you recommend to make future academic activities more effective?",
          },
        ],
      },
      {
        title: "Internship Participation & Development",
        questions: [
          {
            id: "f_internship",
            no: "1",
            type: "single",
            label: "Which internship programme did you attend?",
            options: [
              "BDE Intern",
              "Sales Intern",
              "Admin Executive Intern",
              "HR Assistant Intern",
              "Operations Intern",
              "Placement Assistant Intern",
              "Not attended",
            ],
            required: true,
          },
          {
            id: "f_internship_prep",
            no: "2",
            type: "text",
            label: "How has your internship experience helped prepare you for future job opportunities?",
            showIf: { q: "f_internship", notEquals: "Not attended" },
          },
        ],
      },
      {
        title: "Personal And Professional Development",
        questions: [
          {
            id: "f_dev",
            no: "1",
            type: "grid",
            label: "Compared to when you joined the academy, how would you evaluate your development in the following areas?",
            rowHeader: "Areas of Development",
            rows: [
              "Professional confidence",
              "Communication skills",
              "Presentation skills",
              "Soft skills",
              "Personal grooming",
            ],
            columns: ["No Improvement", "Slight Improvement", "Moderate Improvement", "Significant Improvement"],
            required: true,
          },
          {
            id: "f_prepared",
            no: "2",
            type: "single",
            label: "How prepared do you feel to apply your knowledge and skills in a professional workplace related to your course?",
            options: PREPARED,
            scores: S1_5,
            required: true,
          },
          {
            id: "f_stepping_stone",
            no: "3",
            type: "text",
            label:
              "Do you believe the course will serve as a stepping stone towards your career goals? Explain how the knowledge, skills and experiences gained during the course will support your future career.",
          },
        ],
      },
      {
        title: "Overall Course Experience",
        questions: [
          {
            id: "f_overall",
            no: "1",
            type: "single",
            display: "scale",
            label: "How would you rate your overall experience with the Business Administration / Hospital Management course?",
            options: POOR_TO_EXCELLENT,
            scores: S1_5,
            required: true,
          },
          {
            id: "f_recommend",
            no: "2",
            type: "single",
            label:
              "Would you recommend Skillage Academy to your friends or family members who are interested in pursuing a similar course?",
            options: ["Yes", "No", "Not Sure"],
            required: true,
          },
          {
            id: "f_value",
            no: "3",
            type: "single",
            label:
              "How satisfied are you with the overall value you received from the academy, considering the knowledge, skills, training and support provided in relation to the fees you paid?",
            options: ["Very Dissatisfied", "Dissatisfied", "Neutral", "Satisfied", "Very Satisfied"],
            scores: S1_5,
            required: true,
          },
        ],
      },
      {
        title: "Open Letter",
        questions: [
          {
            id: "f_letter",
            type: "text",
            label:
              "Write an open letter to Skillage Academy sharing your overall journey, memorable experiences, achievements, challenges and final thoughts. You may also include your appreciation, concerns or recommendations.",
            lines: 12,
            maxLength: 10000,
          },
        ],
      },
    ],
  },
];

/** Makes every question, and every name box that belongs to a rating table, required. */
function mandatory(level: Level): Level {
  return {
    ...level,
    sections: level.sections.map((s) => ({
      ...s,
      questions: s.questions.map((q) =>
        q.type === "grid" && q.nameField
          ? { ...q, required: true, nameField: { ...q.nameField, required: true } }
          : { ...q, required: true },
      ),
    })),
  };
}

export const LEVELS: Level[] = PAPER_LEVELS.map(mandatory);

export function getLevel(id: LevelId): Level {
  const level = LEVELS.find((l) => l.id === id);
  if (!level) throw new Error(`Unknown level ${id}`);
  return level;
}

export function resolveQuestion(q: Question, settings: FormSettings): ResolvedQuestion {
  if ((q.type === "grid" || q.type === "matrix") && typeof q.rows === "string") {
    return { ...q, rows: settings[q.rows], rowsFrom: q.rows } as ResolvedQuestion;
  }
  if ((q.type === "single" || q.type === "multi") && q.optionsFrom) {
    return { ...q, options: settings[q.optionsFrom] } as ResolvedQuestion;
  }
  return q as ResolvedQuestion;
}

/** The lists one batch's students see: its own lists where set, the defaults otherwise. */
export function settingsForBatch(defaults: FormSettings, lists: BatchLists | null | undefined): FormSettings {
  const out = { ...defaults };
  for (const k of BATCH_LIST_KEYS) if (lists?.[k]?.length) out[k] = lists[k]!;
  return out;
}

/**
 * For views over several batches: every entry any of them uses, defaults first, then each
 * batch's extra entries, so no batch's answers are left out of the sheet or the analysis.
 */
export function mergeSettings(defaults: FormSettings, lists: (BatchLists | null | undefined)[]): FormSettings {
  const out = { ...defaults };
  for (const k of BATCH_LIST_KEYS) {
    const seen = new Set<string>();
    out[k] = [defaults[k], ...lists.map((l) => l?.[k] ?? [])].flat().filter((x) => !seen.has(x) && seen.add(x));
  }
  return out;
}

/** The questions of a level as they are now: the admin's version if edited, the paper form otherwise. */
export function currentLevel(id: LevelId, settings: Pick<FormSettings, "forms">): Level {
  return settings.forms?.[id] ?? getLevel(id);
}

export type LevelName = { id: LevelId; title: string; short: string };

/** Each level's title and short name, as the admin has set them (the paper's otherwise). */
export function levelNames(settings?: Pick<FormSettings, "forms">): LevelName[] {
  return LEVELS.map((l) => {
    const c = settings?.forms?.[l.id] ?? l;
    return { id: l.id, title: c.title, short: c.short };
  });
}

/** Does this question apply to a batch of this department? (No department given = show everything.) */
export function forDepartment(q: { departments?: string[] }, department?: string | null): boolean {
  if (!department || !q.departments?.length) return true;
  const d = department.toLowerCase();
  return q.departments.some((x) => x.toLowerCase() === d);
}

/**
 * The level ready to show or check: lists filled in, and, when a department is given, only the
 * questions for that department. A follow-up question whose parent question is gone, or whose
 * expected answer no longer exists, is shown to everyone rather than hidden for good.
 */
export function resolveLevel(id: LevelId, settings: FormSettings, department?: string | null): ResolvedLevel {
  const { retired: _retired, ...level } = currentLevel(id, settings);
  const sections = level.sections
    .map((s) => ({ title: s.title, questions: s.questions.filter((q) => forDepartment(q, department)).map((q) => resolveQuestion(q, settings)) }))
    .filter((s) => s.questions.length);
  return { ...level, sections: fixFollowUps(sections) };
}

/**
 * For admin views (sheet, analysis, Excel, AI): the questions for this department (all of them
 * when no department is given), plus every question that has answers in `rows`: questions for
 * another department and questions the admin removed. No answer already collected is left out.
 */
export function viewLevel(id: LevelId, settings: FormSettings, department: string | null | undefined, rows: { answers: Answers }[]): ResolvedLevel {
  const { retired = [], ...level } = currentLevel(id, settings);
  const answered = (qid: string) => rows.some((r) => r.answers[qid] !== undefined);
  const sections = level.sections
    .map((s) => ({
      title: s.title,
      questions: s.questions.filter((q) => forDepartment(q, department) || answered(q.id)).map((q) => resolveQuestion(q, settings)),
    }))
    .filter((s) => s.questions.length);
  const live = new Set(level.sections.flatMap((s) => s.questions.map((q) => q.id)));
  // Paper questions removed before removed questions were kept are found in the paper form.
  const removed = [...retired, ...getLevel(id).sections.flatMap((s) => s.questions)].filter(
    (q, i, all) => !live.has(q.id) && all.findIndex((x) => x.id === q.id) === i && answered(q.id),
  );
  if (removed.length) sections.push({ title: "Removed questions (earlier answers)", questions: removed.map((q) => resolveQuestion(q, settings)) });
  return { ...level, sections: fixFollowUps(sections) };
}

function fixFollowUps(sections: ResolvedSection[]): ResolvedSection[] {
  const byId = new Map(sections.flatMap((s) => s.questions).map((q) => [q.id, q]));
  for (const s of sections) {
    s.questions = s.questions.map((q) => {
      if (!q.showIf) return q;
      const parent = byId.get(q.showIf.q);
      const options = parent && "options" in parent ? [...parent.options, ...(parent.other ? [parent.other] : [])] : null;
      const want = q.showIf.equals ?? q.showIf.notEquals;
      const ok = parent && (!options || want === undefined || options.includes(want));
      if (ok) return q;
      const { showIf: _drop, ...rest } = q;
      return rest as ResolvedQuestion;
    });
  }
  return sections;
}

export function allQuestions(level: ResolvedLevel): ResolvedQuestion[] {
  return level.sections.flatMap((s) => s.questions);
}

/**
 * A scored question with the choices the admin removed added back at the end, so answers
 * given to them still count with their score. Used for analysis, never for the student form.
 */
export function withRetiredChoices<T extends { options: string[]; optionLabels?: string[]; scores?: (number | null)[]; retiredChoices?: SingleQ["retiredChoices"] }>(q: T): T {
  const extra = (q.retiredChoices ?? []).filter((c) => !q.options.includes(c.value));
  if (!extra.length || !q.scores) return q;
  return {
    ...q,
    options: [...q.options, ...extra.map((c) => c.value)],
    scores: [...q.scores, ...extra.map((c) => c.score)],
    optionLabels: [...q.options.map((o) => optionLabel(q, o)), ...extra.map((c) => c.label ?? c.value)],
  };
}

/** The wording to show for a stored single-choice answer. */
export function optionLabel(q: { options: string[]; optionLabels?: string[] }, value: string): string {
  return q.optionLabels?.[q.options.indexOf(value)] ?? value;
}

/** Score columns for a grid: labels and their numeric values. */
export function gridColumns(q: { columns?: string[] }): string[] {
  return q.columns ?? ["1", "2", "3", "4", "5"];
}
