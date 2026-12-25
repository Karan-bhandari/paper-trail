export interface CrewMember {
  name: string;
  role?: string;
  agency?: string;
}

export interface PayloadTag {
  tag: string;
  label: string;
  icon: string;
}

export interface LaunchItem {
  id: string;
  name: string;
  isPast?: boolean;
  probability?: number | null;
  weatherConcerns?: string | null;
  crew?: CrewMember[];
  status: {
    id?: number;
    name: string;
    abbrev: string;
    description: string;
  };
  net: string;
  windowStart: string;
  windowEnd: string;
  rocket: {
    name: string;
    family: string;
  };
  agency: {
    name: string;
    type: string;
  };
  pad: {
    name: string;
    location: string;
    country: string;
    latitude: number | null;
    longitude: number | null;
    timezone: string;
  };
  mission: {
    name: string;
    type: string;
    description: string;
    orbit: string;
  };
  payloadTag: PayloadTag;
  image: string | null;
  webcastUrl: string | null;
  fetchedAt: string;
}

export interface LaunchesPayload {
  updatedAt: string;
  count: number;
  upcomingCount: number;
  previousCount: number;
  launches: LaunchItem[];
  upcoming: LaunchItem[];
  previous: LaunchItem[];
}
