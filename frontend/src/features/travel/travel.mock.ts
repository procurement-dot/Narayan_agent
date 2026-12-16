import { FareAlert, Trip, TravelDocument, TatkalTask, TravelOverview } from './travel.types';

export const INITIAL_OVERVIEW: TravelOverview = {
  upcomingTripsCount: 0,
  planningTripsCount: 0,
  trackedFaresCount: 0,
  faresBelowAverageCount: 0,
  documentsNeedingRenewalCount: 0,
};

export const TRAVEL_TRIPS: Trip[] = [];
export const FARE_ALERTS: FareAlert[] = [];
export const TRAVEL_DOCUMENTS: TravelDocument[] = [];
export const TATKAL_TASKS: TatkalTask[] = [
  {
    id: 'tatkal_1',
    trainNumber: '20674',
    trainName: 'Pune – Mumbai Vande Bharat / Intercity',
    origin: 'Pune Jn',
    destination: 'Mumbai CSMT',
    route: 'Pune Jn → Mumbai CSMT',
    travelDate: '2026-12-05',
    classCode: 'CC / EC',
    openingTime: '10:00 AM IST',
    passengersCount: 3,
    passengers: [
      { name: 'Narayan', age: 38, gender: 'M', berthPreference: 'Window' },
      { name: 'Neha', age: 35, gender: 'F', berthPreference: 'Window' },
      { name: 'Prayan', age: 9, gender: 'M', berthPreference: 'Middle' },
    ],
    status: 'pending',
  },
  {
    id: 'tatkal_2',
    trainNumber: '12966',
    trainName: 'Udaipur City Express',
    origin: 'Pune Jn',
    destination: 'Udaipur City',
    route: 'Pune Jn → Udaipur City',
    travelDate: '2026-12-12',
    classCode: '2A',
    openingTime: '10:00 AM IST',
    passengersCount: 2,
    passengers: [
      { name: 'Narayan', age: 38, gender: 'M', berthPreference: 'Lower' },
      { name: 'Neha', age: 35, gender: 'F', berthPreference: 'Side Lower' },
    ],
    status: 'pending',
  },
];
