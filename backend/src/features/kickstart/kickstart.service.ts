import { kickstartRepository } from './kickstart.repository.js';
import {
  TimelineItemDto,
  WeatherDto,
  NewsItemDto,
  AstroDto,
  AudioBriefDto,
  KickstartTodayDto,
  SynthesizeHoroscopeInput,
  HoroscopeSynthesisDto,
} from './kickstart.dto.js';
import { astroIntelligenceService } from './astroIntelligence.service.js';
import { newsCuratorService } from './newsCurator.service.js';

export class KickstartService {
  async getTodaySynthesis(): Promise<KickstartTodayDto> {
    return kickstartRepository.getTodaySynthesis();
  }

  async getTimeline(): Promise<TimelineItemDto[]> {
    return kickstartRepository.getTimeline();
  }

  async createTimelineItem(input: {
    timeSlot: string;
    title: string;
    detail?: string;
    isEmphasized?: boolean;
  }): Promise<TimelineItemDto> {
    return kickstartRepository.createTimelineItem(input);
  }

  async toggleTimelineItem(id: string): Promise<TimelineItemDto> {
    const updated = await kickstartRepository.toggleTimelineItem(id);
    if (!updated) {
      throw new Error(`Timeline item with ID ${id} not found`);
    }
    return updated;
  }

  async getWeather(): Promise<WeatherDto> {
    return kickstartRepository.getWeather();
  }

  async getNews(): Promise<NewsItemDto[]> {
    return kickstartRepository.getNews();
  }

  async curateNewsByTopics(topics: string[]): Promise<NewsItemDto[]> {
    return newsCuratorService.curateNewsByTopics(topics);
  }

  async getAstro(): Promise<AstroDto[]> {
    return kickstartRepository.getAstro();
  }

  async getAudioBrief(): Promise<AudioBriefDto> {
    return kickstartRepository.getAudioBrief();
  }

  async synthesizeHoroscope(input: SynthesizeHoroscopeInput): Promise<HoroscopeSynthesisDto> {
    return astroIntelligenceService.synthesizeAstroBlueprint({
      birthdate: input.birthdate,
      birthplace: input.birthplace,
      sunSign: input.sunSign,
      moonSign: input.moonSign,
      timeOfBirth: input.timeOfBirth,
      birthchart: input.birthchart,
    });
  }
}

export const kickstartService = new KickstartService();
