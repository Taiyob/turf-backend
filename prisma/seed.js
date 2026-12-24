import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function getFutureDate(daysAhead) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

async function seed() {
  console.log('Seeding TurfZone database...');

  const adminPass = await bcrypt.hash('Admin123!', 10);
  const ownerPass = await bcrypt.hash('Owner123!', 10);
  const playerPass = await bcrypt.hash('Player123!', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@turfzone.com' },
    update: {},
    create: {
      name: 'Rafiqul Islam (Admin)',
      email: 'admin@turfzone.com',
      passwordHash: adminPass,
      role: 'ADMIN',
      phone: '+8801711000001',
    },
  });

  const owner1 = await prisma.user.upsert({
    where: { email: 'owner@turfzone.com' },
    update: {},
    create: {
      name: 'Tanvir Ahmed (Turf Owner)',
      email: 'owner@turfzone.com',
      passwordHash: ownerPass,
      role: 'OWNER',
      phone: '+8801711000002',
    },
  });

  const owner2 = await prisma.user.upsert({
    where: { email: 'owner2@turfzone.com' },
    update: {},
    create: {
      name: 'Nadia Rahman (Arena Owner)',
      email: 'owner2@turfzone.com',
      passwordHash: ownerPass,
      role: 'OWNER',
      phone: '+8801711000003',
    },
  });

  const player1 = await prisma.user.upsert({
    where: { email: 'player@turfzone.com' },
    update: {},
    create: {
      name: 'Sakib Hasan (Player)',
      email: 'player@turfzone.com',
      passwordHash: playerPass,
      role: 'PLAYER',
      phone: '+8801711000004',
    },
  });

  const player2 = await prisma.user.upsert({
    where: { email: 'player2@turfzone.com' },
    update: {},
    create: {
      name: 'Mehedi Karim',
      email: 'player2@turfzone.com',
      passwordHash: playerPass,
      role: 'PLAYER',
      phone: '+8801711000005',
    },
  });

  const existingTurfCount = await prisma.turf.count();
  if (existingTurfCount > 0) {
    console.log('Turfs already seeded. Skipping turf & booking seed.');
    return;
  }

  const turfsData = [
    {
      name: 'Bashundhara FIFA Pro Turf',
      description:
        'FIFA-grade 7-a-side artificial grass football turf with stadium LED floodlights, spectator seating, locker rooms, and free drinking water.',
      sportType: 'FOOTBALL',
      city: 'Dhaka',
      address: 'Block D, Bashundhara R/A, Dhaka 1229',
      pricePerHour: 35,
      imageUrl:
        'https://images.unsplash.com/photo-1529900748604-07564a03e7a6?auto=format&fit=crop&w=1200&q=80',
      amenities: ['Floodlights', 'Parking', 'Changing Room', 'Drinking Water', 'First Aid'],
      openTime: '06:00',
      closeTime: '23:00',
      ownerId: owner1.id,
    },
    {
      name: 'Dhanmondi Premier Box Cricket',
      description:
        'High-ceiling netted box cricket arena with shock-absorbent astro pitch, bowling machine availability, scoreboard, and rooftop ventilation.',
      sportType: 'CRICKET',
      city: 'Dhaka',
      address: 'Road 27, Dhanmondi, Dhaka 1209',
      pricePerHour: 30,
      imageUrl:
        'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1200&q=80',
      amenities: ['Floodlights', 'Equipment Rental', 'Drinking Water', 'Cafeteria'],
      openTime: '07:00',
      closeTime: '23:00',
      ownerId: owner1.id,
    },
    {
      name: 'Uttara Smash Indoor Badminton',
      description:
        'Air-conditioned 4-court BWF-standard synthetic mat badminton arena with anti-glare lighting and pro racket rentals.',
      sportType: 'BADMINTON',
      city: 'Dhaka',
      address: 'Sector 11, Gareeb-E-Newaz Ave, Uttara, Dhaka',
      pricePerHour: 18,
      imageUrl:
        'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1200&q=80',
      amenities: ['Air Conditioned', 'Locker Room', 'Equipment Rental', 'Parking'],
      openTime: '06:00',
      closeTime: '22:00',
      ownerId: owner1.id,
    },
    {
      name: 'Gulshan Elite Clay Tennis Club',
      description:
        'Tournament-ready outdoor tennis courts with smooth acrylic surface, night lighting, ball boy service, and lounge access.',
      sportType: 'TENNIS',
      city: 'Dhaka',
      address: 'Road 90, Gulshan 2, Dhaka 1212',
      pricePerHour: 45,
      imageUrl:
        'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=1200&q=80',
      amenities: ['Floodlights', 'Parking', 'Lounge', 'Changing Room', 'Cafeteria'],
      openTime: '06:00',
      closeTime: '21:00',
      ownerId: owner2.id,
    },
    {
      name: 'Chattogram Portside Football Arena',
      description:
        'Spacious 6-a-side rooftop football turf overlooking the city with cushioned turf grass, high perimeter nets, and dedicated parking.',
      sportType: 'FOOTBALL',
      city: 'Chattogram',
      address: 'GEC Circle, CDA Avenue, Chattogram',
      pricePerHour: 28,
      imageUrl:
        'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?auto=format&fit=crop&w=1200&q=80',
      amenities: ['Floodlights', 'Parking', 'Drinking Water', 'Spectator Zone'],
      openTime: '06:00',
      closeTime: '23:00',
      ownerId: owner2.id,
    },
    {
      name: 'Agrabad Hardwood Basketball Court',
      description:
        'Full-size indoor maple-finish basketball court with glass backboards, shot clocks, and team benches for league or pickup games.',
      sportType: 'BASKETBALL',
      city: 'Chattogram',
      address: 'Agrabad Commercial Area, Chattogram',
      pricePerHour: 25,
      imageUrl:
        'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80',
      amenities: ['Air Conditioned', 'Scoreboard', 'Changing Room', 'Drinking Water'],
      openTime: '07:00',
      closeTime: '22:00',
      ownerId: owner2.id,
    },
    {
      name: 'Sylhet Green Valley Cricket Turf',
      description:
        'Lush outdoor-indoor hybrid cricket practice and match arena in Sylhet with pro turf matting and evening match lighting.',
      sportType: 'CRICKET',
      city: 'Sylhet',
      address: 'Zindabazar Main Road, Sylhet',
      pricePerHour: 22,
      imageUrl:
        'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=1200&q=80',
      amenities: ['Floodlights', 'Parking', 'Drinking Water', 'First Aid'],
      openTime: '06:00',
      closeTime: '22:00',
      ownerId: owner1.id,
    },
    {
      name: 'Banani Nightfall 5v5 Futsal',
      description:
        'Fast-paced 5v5 futsal turf in Banani designed for corporate leagues and late-night friendly matches with café seating.',
      sportType: 'FOOTBALL',
      city: 'Dhaka',
      address: 'Road 11, Banani, Dhaka 1213',
      pricePerHour: 40,
      imageUrl:
        'https://images.unsplash.com/photo-1459865264687-595d652de67e?auto=format&fit=crop&w=1200&q=80',
      amenities: ['Floodlights', 'Cafeteria', 'Locker Room', 'Parking', 'Bibs Included'],
      openTime: '07:00',
      closeTime: '23:00',
      ownerId: owner2.id,
    },
  ];

  const createdTurfs = [];
  for (const data of turfsData) {
    const turf = await prisma.turf.create({ data });
    createdTurfs.push(turf);
  }

  // Create realistic sample bookings across statuses so all 3 dashboards show rich real data
  const sampleBookings = [
    {
      turf: createdTurfs[0],
      player: player1,
      bookingDate: getFutureDate(1),
      timeSlot: '19:00-20:00',
      status: 'APPROVED',
      paymentStatus: 'PAID',
      notes: '7v7 friendly match, need bibs please.',
    },
    {
      turf: createdTurfs[1],
      player: player1,
      bookingDate: getFutureDate(2),
      timeSlot: '18:00-19:00',
      status: 'PAID',
      paymentStatus: 'PAID',
      notes: 'Office cricket match.',
    },
    {
      turf: createdTurfs[2],
      player: player1,
      bookingDate: getFutureDate(3),
      timeSlot: '20:00-21:00',
      status: 'PENDING',
      paymentStatus: 'UNPAID',
      notes: 'Doubles session.',
    },
    {
      turf: createdTurfs[0],
      player: player2,
      bookingDate: getFutureDate(0),
      timeSlot: '17:00-18:00',
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      notes: 'Weekend tournament warm-up.',
    },
    {
      turf: createdTurfs[3],
      player: player2,
      bookingDate: getFutureDate(1),
      timeSlot: '08:00-09:00',
      status: 'APPROVED',
      paymentStatus: 'PAID',
      notes: 'Morning singles match.',
    },
    {
      turf: createdTurfs[4],
      player: player2,
      bookingDate: getFutureDate(2),
      timeSlot: '21:00-22:00',
      status: 'PAID',
      paymentStatus: 'PAID',
      notes: 'Late evening match.',
    },
  ];

  for (let i = 0; i < sampleBookings.length; i += 1) {
    const item = sampleBookings[i];
    await prisma.booking.create({
      data: {
        turfId: item.turf.id,
        playerId: item.player.id,
        bookingDate: item.bookingDate,
        timeSlot: item.timeSlot,
        totalAmount: item.turf.pricePerHour,
        notes: item.notes,
        status: item.status,
        payment: {
          create: {
            userId: item.player.id,
            amount: item.turf.pricePerHour,
            currency: 'usd',
            status: item.paymentStatus,
            paidAt: item.paymentStatus === 'PAID' ? new Date() : null,
            stripeSessionId:
              item.paymentStatus === 'PAID' ? `cs_test_seed_session_${i + 1}` : null,
          },
        },
      },
    });
  }

  console.log('Seed completed successfully!');
  console.log('Demo Accounts:');
  console.log(`  Admin:  ${admin.email} / Admin123!`);
  console.log(`  Owner:  ${owner1.email} / Owner123!`);
  console.log(`  Player: ${player1.email} / Player123!`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
