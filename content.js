/* =========================================================
   YOUR CONTENT — edit this file to make the site yours.
   Everything on the page (text, projects, links) comes from here.
   ========================================================= */

export const site = {
  name: "Aya",
  kana: "ほしぞら · stargazing", // small text above your name
  tagline: "human-centered AI · cloud & data · Copenhagen",

  about: {
    title: "hi, i'm Aya ✿",
    paragraphs: [
      "I'm finishing my MSc in Human-Centered Artificial Intelligence at DTU, after a B.Eng in Computer Science there. I like building scalable things that turn data and technology into real, practical value, and making them feel good to use.",
      "At Phillips Medisize I build AWS cloud and IoT solutions that let medical devices talk securely to backend systems, work on secure patient data handling, and explore how Generative AI can improve healthcare tools.",
      "Outside of code I founded and lead the Arab Student Association in Copenhagen, volunteer as a swim instructor and lifeguard, and spend way too long looking at the night sky.",
    ],
    likes: ["northern lights", "stars & the moon", "rain", "plants", "ghibli", "jujutsu kaisen", "avatar", "macOS", "lo-fi", "swimming"],
    skills: ["Python", "Java", "AWS (CDK, Lambda, DynamoDB)", "Docker", "Flutter", "PyTorch", "TensorFlow", "SQL", "Figma", "Swift", "Kotlin", "OpenAI API"],
    languages: ["Danish (native)", "Arabic (native)", "English (fluent)", "Spanish (intermediate)"],
  },

  // Each project becomes a constellation in the sky.
  // x: -1 (left edge) to 1 (right edge). y: height in the sky (0 = just above the hills, 1.6 = top after scrolling up).
  // stars: the constellation's shape, as [x, y] offsets. Make up any shape you like!
  projects: [
    {
      name: "Song Genre Clustering",
      description: "Clustering Spotify songs with unsupervised and supervised learning to predict genres and recommend similar music.",
      tags: ["Python", "Machine learning", "Jupyter"],
      link: "https://github.com/Ayafahim/computational_tools",
      x: -0.62, y: 0.6,
      // a music note ♪
      stars: [[0, 0], [0.035, -0.015], [0.055, 0.01], [0.055, 0.12], [0.13, 0.14], [0.13, 0.05], [0.11, 0.03]],
    },
    {
      name: "Avatar Network Analysis",
      description: "Mapping character relationships and emotions in Avatar: The Last Airbender with social network and sentiment analysis across every episode. (Psst: try typing the name of an element.)",
      tags: ["Python", "pandas", "NetworkX", "matplotlib"],
      link: "https://github.com/Ayafahim/avatar_project",
      x: 0.05, y: 0.62,
      // Aang's arrow
      stars: [[0.06, 0.16], [0.06, 0.03], [0, 0.1], [0.06, 0.03], [0.12, 0.1]],
    },
    {
      name: "NYC Parking Violations",
      description: "Exploring New York City parking violations with data analysis, visual storytelling and machine learning predictions.",
      tags: ["Python", "pandas", "Machine learning"],
      link: "https://github.com/Ayafahim/NYC_parking",
      x: 0.42, y: 0.36,
      // a little skyline
      stars: [[0, 0], [0, 0.05], [0.04, 0.05], [0.04, 0.11], [0.08, 0.11], [0.08, 0.04], [0.13, 0.04], [0.13, 0.08], [0.17, 0.08], [0.17, 0]],
    },
    {
      name: "Secure Medical IoT (thesis)",
      description: "My B.Eng thesis with Phillips Medisize: microcertificate handling and verification for secure patient data from IoT medical devices, built on AWS.",
      tags: ["AWS CDK", "Java", "IoT", "Security"],
      link: "",
      x: -0.25, y: 1.5,
      // a shield
      stars: [[0, 0.06], [0.05, 0.09], [0.1, 0.06], [0.09, 0], [0.05, -0.04], [0.01, 0], [0, 0.06]],
    },
  ],

  education: [
    { title: "MSc, Human-Centered Artificial Intelligence", school: "DTU", dates: "2024 – 2026" },
    { title: "B.Eng, Computer Science", school: "DTU", dates: "2020 – 2024" },
  ],

  experience: [
    { role: "Student Developer", company: "Phillips Medisize", dates: "2022 – now", note: "AWS cloud and IoT solutions for medical devices, event-driven architecture, secure patient data, UX for clinical apps and Generative AI exploration." },
    { role: "Student Ambassador", company: "IDA", dates: "2025 – now", note: "Talks, events and outreach for students." },
    { role: "Founder & President", company: "Arabisk Studenterforening", dates: "2024 – now", note: "Started and lead a student union for Arab students and anyone interested in Arab culture across Copenhagen." },
    { role: "Swim Instructor & Lifeguard", company: "SheZone", dates: "2023 – now", note: "Volunteer teaching girls and women to swim." },
    { role: "Teaching Assistant", company: "DTU", dates: "2022", note: "Discrete mathematics." },
    { role: "Student Developer", company: "LB Forsikring", dates: "2022", note: "Salesforce (Apex) and web development." },
  ],

  music: {
    // The one lo-fi song that plays with the "music" button.
    song: "midnight aurora",
    artist: "lo-fi beat, made in code for this site",
    // To play a real song instead: put an .mp3 file in this folder and write its name here,
    // e.g. file: "my-song.mp3" (and update the song/artist above).
    file: "",
  },

  contact: {
    email: "ayafahim@outlook.dk",
    links: [
      { label: "GitHub", url: "https://github.com/Ayafahim" },
      { label: "LinkedIn", url: "https://www.linkedin.com/in/ayafahim" },
    ],
  },
};
