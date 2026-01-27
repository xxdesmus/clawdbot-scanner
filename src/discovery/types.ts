// Discovery system types

export interface Target {
  id: string;
  ip: string;
  port: number;
  source: 'shodan' | 'mdns';
  location?: {
    country: string;
    city: string;
  };
  discovered: Date;
  metadata: Record<string, any>;
}

export interface ShodanHost {
  ip_str: string;
  port: number;
  location?: {
    country_name?: string;
    city?: string;
  };
  data?: string;
  [key: string]: any;
}

export interface BannerInfo {
  service?: string;
  version?: string;
  hostname?: string;
  [key: string]: any;
}

export interface MDNSService {
  name: string;
  hostname: string;
  port: number;
  txtRecords: Record<string, string>;
}
