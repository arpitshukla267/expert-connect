import type { Expert } from "./domain";

// Homepage copy and discovery groups live here so they can be edited without
// changing stored consultant categories, profiles or booking records.
export const guidanceAreas = [
  {
    name: "Finance",
    title: "Make Sense of Your Money.",
    description:
      "Whether you’re planning, investing, borrowing, managing taxes or trying to organise your finances, speak with professionals who work with money every day.",
    topics: [
      "Personal Finance",
      "Investment Guidance",
      "Tax Planning",
      "Income Tax",
      "GST",
      "Loans & Credit",
      "Insurance",
      "Accounting",
      "Business Finance",
      "Financial Planning",
      "Debt Management",
      "Cash Flow",
    ],
    categories: ["Finance"],
    cta: "Explore Finance Experts",
    question: "Is this investment suitable for me?",
    situation: "Your money needs a plan.",
  },
  {
    name: "Business",
    title: "Build With Better Decisions.",
    description:
      "Every business reaches a point where the next move isn’t obvious. Discuss your challenges with professionals experienced in starting, operating and growing businesses.",
    topics: [
      "Startup Planning",
      "Business Models",
      "Growth Strategy",
      "Sales",
      "Marketing",
      "Pricing",
      "Operations",
      "Business Registration",
      "Compliance",
      "Funding Preparation",
      "Team & Hiring",
      "Business Expansion",
    ],
    categories: ["Business", "Marketing", "Leadership"],
    cta: "Explore Business Experts",
    question: "How should I price my service?",
    situation: "Your business has reached a difficult decision.",
  },
  {
    name: "Career & Jobs",
    title: "Plan Your Next Professional Move.",
    description:
      "Your next job, salary, role or career change can affect years of your professional life. Get an experienced perspective before deciding what’s next.",
    topics: [
      "Career Direction",
      "Job Search",
      "Resume Review",
      "Interview Preparation",
      "Career Change",
      "Salary Negotiation",
      "LinkedIn Profile",
      "Fresher Guidance",
      "Promotion Strategy",
      "Professional Growth",
    ],
    categories: ["Career", "Career & Jobs", "Career & Recruitment"],
    cta: "Explore Career Experts",
    question: "Should I change jobs?",
    situation: "Your career feels stuck.",
  },
  {
    name: "Skills",
    title: "Learn With a Direction.",
    description:
      "Don’t choose a skill because everyone else is learning it. Choose one because it takes you where you want to go.",
    topics: [
      "Artificial Intelligence",
      "Coding",
      "Web Development",
      "App Development",
      "UI/UX Design",
      "Graphic Design",
      "Digital Marketing",
      "Data Analytics",
      "Sales Skills",
      "Communication Skills",
      "Professional English",
      "Learning Roadmaps",
    ],
    categories: ["Skills", "Professional Skills", "Technology", "Design", "Education"],
    cta: "Explore Skill Experts",
    question: "Which skill should I learn next?",
    situation: "You need new skills but don’t know which ones.",
  },
  {
    name: "Online Earning",
    title: "Turn What You Know Into Income.",
    description:
      "Online earning isn’t one method. It could mean freelancing, remote work, selling services, creating content or building an online business. Find out which route makes sense for you.",
    topics: [
      "Freelancing",
      "Remote Work",
      "Client Acquisition",
      "Digital Services",
      "Content Creation",
      "YouTube",
      "Creator Monetisation",
      "Affiliate Marketing",
      "E-commerce",
      "Personal Branding",
      "Online Consulting",
      "Portfolio & Pricing",
    ],
    categories: ["Online Earning", "Digital Work & Online Earning"],
    cta: "Explore Online Earning Experts",
    question: "How do I start freelancing?",
    situation: "You want to create an income stream online.",
  },
  {
    name: "Legal",
    title: "Know Where You Stand.",
    description:
      "Legal situations become harder when you don’t understand the options available to you. Discuss your matter privately with an appropriate legal professional.",
    topics: [
      "Property Matters",
      "Landlord & Tenant",
      "Marriage & Family",
      "Divorce",
      "Consumer Matters",
      "Cyber Crime",
      "Online Fraud",
      "Employment Issues",
      "Business Contracts",
      "Legal Notices",
      "Agreements",
      "Payment Disputes",
      "General Legal Guidance",
    ],
    categories: ["Legal"],
    cta: "Explore Legal Experts",
    question: "What does this legal notice mean?",
    situation: "You need to understand a legal situation.",
  },
] as const;

export type GuidanceArea = (typeof guidanceAreas)[number];

export function matchesGuidanceArea(expert: Expert, name: string): boolean {
  if (name === "All experts")
    return guidanceAreas.some((area) => matchesGuidanceArea(expert, area.name));
  const area = guidanceAreas.find((area) => area.name === name);
  if (!area) return false;
  if (area.categories.some((category) => category.toLowerCase() === expert.category.toLowerCase()))
    return true;
  // Online earning is a specialisation as well as a category. Only match
  // concrete skills in a profile; do not assume every marketer is a freelancer.
  if (name === "Online Earning") {
    return /freelanc|remote work|client acquisition|digital services|content creation|youtube|creator monet|affiliate|e-commerce|personal branding|online consulting/i.test(
      `${expert.headline} ${expert.skills.join(" ")}`,
    );
  }
  return false;
}

export const guidanceSteps = [
  { title: "Find", copy: "Choose your category or search for the specific help you need." },
  {
    title: "Select",
    copy: "Compare experts by experience, expertise, language, reviews and consultation fee.",
  },
  {
    title: "Connect",
    copy: "Choose an available time and discuss your question directly in a one-to-one consultation.",
  },
];
