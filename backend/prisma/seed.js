const bcrypt = require('bcryptjs');
const {
  Language,
  LocalBodyType,
  PrismaClient,
  RoleName,
  VerificationStatus,
} = require('@prisma/client');

const prisma = new PrismaClient();

const KERALA_DISTRICTS = [
  { code: 'KL-01', name: 'Thiruvananthapuram', nameMl: 'തിരുവനന്തപുരം' },
  { code: 'KL-02', name: 'Kollam', nameMl: 'കൊല്ലം' },
  { code: 'KL-03', name: 'Pathanamthitta', nameMl: 'പത്തനംതിട്ട' },
  { code: 'KL-04', name: 'Alappuzha', nameMl: 'ആലപ്പുഴ' },
  { code: 'KL-05', name: 'Kottayam', nameMl: 'കോട്ടയം' },
  { code: 'KL-06', name: 'Idukki', nameMl: 'ഇടുക്കി' },
  { code: 'KL-07', name: 'Ernakulam', nameMl: 'എറണാകുളം' },
  { code: 'KL-08', name: 'Thrissur', nameMl: 'തൃശ്ശൂർ' },
  { code: 'KL-09', name: 'Palakkad', nameMl: 'പാലക്കാട്' },
  { code: 'KL-10', name: 'Malappuram', nameMl: 'മലപ്പുറം' },
  { code: 'KL-11', name: 'Kozhikode', nameMl: 'കോഴിക്കോട്' },
  { code: 'KL-12', name: 'Wayanad', nameMl: 'വയനാട്' },
  { code: 'KL-13', name: 'Kannur', nameMl: 'കണ്ണൂർ' },
  { code: 'KL-14', name: 'Kasaragod', nameMl: 'കാസർഗോഡ്' },
];

const INITIAL_CATEGORIES = [
  { slug: 'coconut-climbers', name: 'Coconut Climbers', nameMl: 'തെങ്ങുകയറ്റം', iconName: 'TreePalm', sortOrder: 1, basePrice: 500 },
  { slug: 'plumbers', name: 'Plumbers', nameMl: 'പ്ലംബർ', iconName: 'Wrench', sortOrder: 2, basePrice: 450 },
  { slug: 'electricians', name: 'Electricians', nameMl: 'ഇലക്ട്രീഷ്യൻ', iconName: 'Zap', sortOrder: 3, basePrice: 450 },
  { slug: 'carpenters', name: 'Carpenters', nameMl: 'ആശാരി', iconName: 'Hammer', sortOrder: 4, basePrice: 600 },
  { slug: 'masons', name: 'Masons', nameMl: 'മേസ്തിരി', iconName: 'BrickWall', sortOrder: 5, basePrice: 800 },
  { slug: 'taxi-drivers', name: 'Taxi Drivers', nameMl: 'ടാക്സി ഡ്രൈവർ', iconName: 'Car', sortOrder: 6, basePrice: 400 },
  { slug: 'auto-drivers', name: 'Auto Drivers', nameMl: 'ഓട്ടോ ഡ്രൈവർ', iconName: 'Navigation', sortOrder: 7, basePrice: 150 },
  { slug: 'home-nursing', name: 'Home Nursing', nameMl: 'ഹോം നഴ്സിംഗ്', iconName: 'HeartPulse', sortOrder: 8, basePrice: 900 },
  { slug: 'bystander-services', name: 'Bystander Services', nameMl: 'ബൈസ്റ്റാൻഡർ സേവനം', iconName: 'Users', sortOrder: 9, basePrice: 800 },
  { slug: 'cleaning-services', name: 'Cleaning Services', nameMl: 'ക്ലീനിംഗ് സേവനം', iconName: 'Sparkles', sortOrder: 10, basePrice: 500 },
  { slug: 'agricultural-labour', name: 'Agricultural Labour', nameMl: 'കാർഷിക തൊഴിലാളി', iconName: 'Sprout', sortOrder: 11, basePrice: 650 },
  { slug: 'delivery-helpers', name: 'Delivery Helpers', nameMl: 'ഡെലിവറി സഹായി', iconName: 'Package', sortOrder: 12, basePrice: 250 },
  { slug: 'mechanics', name: 'Mechanics', nameMl: 'മെക്കാനിക്ക്', iconName: 'Settings', sortOrder: 13, basePrice: 500 },
  { slug: 'event-helpers', name: 'Event Helpers', nameMl: 'ഇവന്റ് സഹായികൾ', iconName: 'CalendarCheck', sortOrder: 14, basePrice: 700 },
  { slug: 'gardening-services', name: 'Gardening Services', nameMl: 'ഗാർഡനിംഗ്', iconName: 'Flower2', sortOrder: 15, basePrice: 550 },
  { slug: 'painting-services', name: 'Painting Services', nameMl: 'പെയിന്റിംഗ്', iconName: 'Paintbrush', sortOrder: 16, basePrice: 800 },
];

const PERMISSIONS = [
  { code: 'territory:manage', module: 'territory', description: 'Create and manage districts, local bodies, wards, territories' },
  { code: 'franchise:manage', module: 'franchise', description: 'Create, approve, and manage franchises' },
  { code: 'worker:verify', module: 'worker', description: 'Approve or reject worker applications and documents' },
  { code: 'booking:create', module: 'booking', description: 'Create service bookings' },
  { code: 'booking:manage', module: 'booking', description: 'Manage and assign bookings within scope' },
  { code: 'finance:configure', module: 'finance', description: 'Configure commission rates and subscription plans' },
  { code: 'finance:view', module: 'finance', description: 'View earnings, commissions, and settlements' },
  { code: 'audit:view', module: 'audit', description: 'View platform audit logs' },
];

async function main() {
  console.info('Seeding THE HELPER database...');

  const permMap = new Map();
  for (const p of PERMISSIONS) {
    const perm = await prisma.permission.upsert({
      where: { code: p.code },
      update: { description: p.description, module: p.module },
      create: p,
    });
    permMap.set(p.code, perm.id);
  }

  const roleDefs = [
    {
      name: RoleName.SUPER_ADMIN,
      description: 'Platform owner with global access across Kerala',
      perms: PERMISSIONS.map((p) => p.code),
    },
    {
      name: RoleName.FRANCHISE_ADMIN,
      description: 'Exclusive territory franchise owner',
      perms: ['worker:verify', 'booking:create', 'booking:manage', 'finance:view'],
    },
    {
      name: RoleName.FRANCHISE_STAFF,
      description: 'Franchise staff operator within assigned territory',
      perms: ['worker:verify', 'booking:create', 'booking:manage'],
    },
    {
      name: RoleName.WORKER,
      description: 'Verified local service provider',
      perms: ['finance:view'],
    },
    {
      name: RoleName.CUSTOMER,
      description: 'Service booking customer',
      perms: ['booking:create'],
    },
  ];

  const roleMap = new Map();
  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description },
      create: { name: r.name, description: r.description },
    });
    roleMap.set(r.name, role.id);

    for (const permCode of r.perms) {
      const permId = permMap.get(permCode);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
    }
  }

  const districtMap = new Map();
  for (const d of KERALA_DISTRICTS) {
    const district = await prisma.district.upsert({
      where: { code: d.code },
      update: { name: d.name, nameMl: d.nameMl },
      create: d,
    });
    districtMap.set(d.code, district.id);
  }

  const ernakulamId = districtMap.get('KL-07');
  const kumbalanghiLB = await prisma.localBody.upsert({
    where: { code: 'KL07-GP-KUMBALANGHI' },
    update: {},
    create: {
      districtId: ernakulamId,
      type: LocalBodyType.GRAMA_PANCHAYAT,
      code: 'KL07-GP-KUMBALANGHI',
      name: 'Kumbalanghi Grama Panchayat',
      nameMl: 'കുമ്പളങ്ങി ഗ്രാമപഞ്ചായത്ത്',
      totalWards: 17,
      panchayat: {
        create: {
          blockName: 'Palluruthy',
          talukName: 'Kochi',
          pinCode: '682007',
        },
      },
    },
  });

  const pilotTerritory = await prisma.territory.upsert({
    where: { code: 'KL07-GP-KUMBALANGHI-T1' },
    update: {},
    create: {
      code: 'KL07-GP-KUMBALANGHI-T1',
      name: 'Kumbalanghi Grama Panchayat Territory',
      districtId: ernakulamId,
      localBodyId: kumbalanghiLB.id,
      localBodyType: LocalBodyType.GRAMA_PANCHAYAT,
      wardRange: 'ALL',
    },
  });

  for (let w = 1; w <= 5; w++) {
    await prisma.ward.upsert({
      where: { localBodyId_wardNumber: { localBodyId: kumbalanghiLB.id, wardNumber: w } },
      update: { territoryId: pilotTerritory.id },
      create: {
        localBodyId: kumbalanghiLB.id,
        wardNumber: w,
        name: `Ward ${w}`,
        nameMl: `വാർഡ് ${w}`,
        territoryId: pilotTerritory.id,
      },
    });
  }

  for (const cat of INITIAL_CATEGORIES) {
    const category = await prisma.serviceCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, nameMl: cat.nameMl, sortOrder: cat.sortOrder },
      create: {
        slug: cat.slug,
        name: cat.name,
        nameMl: cat.nameMl,
        iconName: cat.iconName,
        sortOrder: cat.sortOrder,
      },
    });

    await prisma.service.upsert({
      where: { slug: `${cat.slug}-standard` },
      update: {},
      create: {
        categoryId: category.id,
        slug: `${cat.slug}-standard`,
        name: `${cat.name} — Standard Service`,
        nameMl: `${cat.nameMl} — സാധാരണ സേവനം`,
        basePrice: cat.basePrice,
        unitLabel: 'per visit',
        estimatedMins: 60,
      },
    });
  }

  await prisma.commissionConfig.upsert({
    where: { name: 'Kerala Standard Commission' },
    update: {},
    create: {
      name: 'Kerala Standard Commission',
      workerPercent: 75.0,
      franchisePercent: 15.0,
      platformPercent: 10.0,
      taxPercent: 0,
      gatewayFeePercent: 0,
      isDefault: true,
    },
  });

  const plans = [
    {
      code: 'FREE',
      name: 'Free Plan',
      nameMl: 'സൗജന്യ പ്ലാൻ',
      description: 'Basic listing for local service providers',
      price: 0,
      durationDays: 365,
      maxServices: 2,
      priorityBoost: 0,
      benefits: ['Up to 2 service categories', 'Standard booking notifications'],
    },
    {
      code: 'BASIC',
      name: 'Basic Plan',
      nameMl: 'ബേസിക് പ്ലാൻ',
      description: 'For active local professionals',
      price: 199,
      durationDays: 30,
      maxServices: 5,
      priorityBoost: 10,
      benefits: ['Up to 5 service categories', 'Priority search listing', 'WhatsApp job alerts'],
    },
    {
      code: 'PREMIUM',
      name: 'Premium Plan',
      nameMl: 'പ്രീമിയം പ്ലാൻ',
      description: 'Maximum visibility & priority job matching',
      price: 299,
      durationDays: 30,
      maxServices: 16,
      priorityBoost: 25,
      benefits: ['Unlimited categories', 'Top search badge', 'Instant payout priority'],
    },
  ];

  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: { price: plan.price, benefits: plan.benefits },
      create: plan,
    });
  }

  const adminPassword = await bcrypt.hash('Admin@1234', 10);
  const franchisePassword = await bcrypt.hash('Franchise@1234', 10);

  await prisma.user.upsert({
    where: { phone: '+919000000001' },
    update: {},
    create: {
      phone: '+919000000001',
      email: 'admin@thehelper.in',
      passwordHash: adminPassword,
      fullName: 'THE HELPER Super Admin',
      preferredLanguage: Language.EN,
      isPhoneVerified: true,
      roleId: roleMap.get(RoleName.SUPER_ADMIN),
    },
  });

  const franchiseOwner = await prisma.user.upsert({
    where: { phone: '+919000000002' },
    update: {},
    create: {
      phone: '+919000000002',
      email: 'kumbalanghi@thehelper.in',
      passwordHash: franchisePassword,
      fullName: 'Ramesh Nair (Kumbalanghi Franchise)',
      preferredLanguage: Language.ML,
      isPhoneVerified: true,
      roleId: roleMap.get(RoleName.FRANCHISE_ADMIN),
    },
  });

  await prisma.franchise.upsert({
    where: { franchiseCode: 'FR-KL07-001' },
    update: {},
    create: {
      franchiseCode: 'FR-KL07-001',
      businessName: 'Kumbalanghi Akshaya Helper Hub',
      ownerUserId: franchiseOwner.id,
      territoryId: pilotTerritory.id,
      contactPhone: '+919000000002',
      contactEmail: 'kumbalanghi@thehelper.in',
      officeAddress: 'Near Kumbalanghi Grama Panchayat Office, Kochi 682007',
      status: VerificationStatus.APPROVED,
    },
  });

  const customerUser = await prisma.user.upsert({
    where: { phone: '+919000000003' },
    update: {},
    create: {
      phone: '+919000000003',
      fullName: 'Lakshmi Menon',
      preferredLanguage: Language.ML,
      isPhoneVerified: true,
      roleId: roleMap.get(RoleName.CUSTOMER),
    },
  });

  await prisma.customer.upsert({
    where: { userId: customerUser.id },
    update: {},
    create: {
      userId: customerUser.id,
      districtId: ernakulamId,
      territoryId: pilotTerritory.id,
      addressLine: 'House No 12/45, Kumbalanghi South',
      pinCode: '682007',
    },
  });

  console.info('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
