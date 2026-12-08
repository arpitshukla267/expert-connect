export type Expert = {
  id: number;
  name: string;
  role: string;
  category: string;
  experience: number;
  rating: number;
  reviews: number;
  sessions: number;
  price: number;
  next: string;
  available: boolean;
  languages: string;
  skills: string[];
  photo: string;
  position?: string;
  description: string;
};

// Sample profiles for the local interface. These do not represent bookable accounts.
export const experts: Expert[] = [
  {
    id: 1,
    name: "Aarav Mehta",
    role: "Startup & product strategy",
    category: "Business",
    experience: 12,
    rating: 4.96,
    reviews: 184,
    sessions: 640,
    price: 899,
    next: "Today, 6:30 PM",
    available: true,
    languages: "English, Hindi",
    skills: ["Fundraising", "Product strategy", "Go-to-market"],
    photo:
      "https://images.unsplash.com/photo-1642257859842-c95f9fa8121d?auto=format&fit=crop&w=700&q=85",
    position: "50% 34%",
    description:
      "Bring a challenge, leave with a clearer plan. Explore product positioning, your pitch, and the next steps for your business.",
  },
  {
    id: 2,
    name: "Naina Kapoor",
    role: "Product design & UX",
    category: "Design",
    experience: 10,
    rating: 4.92,
    reviews: 127,
    sessions: 412,
    price: 749,
    next: "Today, 7:00 PM",
    available: true,
    languages: "English, Hindi",
    skills: ["UX review", "Design systems", "Portfolio"],
    photo:
      "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=700&q=85",
    position: "50% 42%",
    description:
      "Get a fresh perspective on your product, improve your design portfolio, or work through a tricky user experience problem.",
  },
  {
    id: 3,
    name: "Rohan Iyer",
    role: "Software engineering & mentoring",
    category: "Technology",
    experience: 9,
    rating: 4.89,
    reviews: 103,
    sessions: 376,
    price: 699,
    next: "Tomorrow, 10:00 AM",
    available: false,
    languages: "English, Tamil",
    skills: ["React", "System design", "Career growth"],
    photo:
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=700&q=85",
    position: "50% 40%",
    description:
      "Talk through architecture decisions, get guidance on React, and make a practical plan for your engineering career.",
  },
  {
    id: 4,
    name: "Meera Sethi",
    role: "Tax planning & business finance",
    category: "Finance",
    experience: 14,
    rating: 4.98,
    reviews: 219,
    sessions: 821,
    price: 999,
    next: "Today, 8:15 PM",
    available: true,
    languages: "English, Hindi, Punjabi",
    skills: ["GST", "Tax planning", "Startups"],
    photo:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=700&q=85",
    position: "50% 43%",
    description:
      "Discuss business finances, understand your tax questions, and get a structured list of next steps for your company.",
  },
];

export const workshops = [
  {
    id: 1,
    day: "28",
    month: "OCT",
    title: "Your next big idea.\nA clearer game plan.",
    name: "Build a fundable startup story",
    expert: "Aarav Mehta",
    category: "BUSINESS & STARTUPS",
    time: "6:00 PM · 90 min",
    price: 599,
    color: "peach",
    topics: [
      "Shape a clear customer problem",
      "Tell a compelling product story",
      "Structure your first pitch",
    ],
  },
  {
    id: 2,
    day: "02",
    month: "NOV",
    title: "Good design opens doors.\nGreat portfolios do, too.",
    name: "Design a portfolio that gets interviews",
    expert: "Naina Kapoor",
    category: "DESIGN & CREATIVITY",
    time: "11:00 AM · 75 min",
    price: 449,
    color: "lilac",
    topics: [
      "Choose your strongest projects",
      "Write a clear case study",
      "Prepare for a portfolio interview",
    ],
  },
  {
    id: 3,
    day: "05",
    month: "NOV",
    title: "Know your numbers.\nGrow with confidence.",
    name: "Practical tax planning for founders",
    expert: "Meera Sethi",
    category: "FINANCE & BUSINESS",
    time: "5:30 PM · 60 min",
    price: 699,
    color: "blue",
    topics: [
      "Organise your business records",
      "Understand common tax questions",
      "Plan an informed discussion with your advisor",
    ],
  },
];

export const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
