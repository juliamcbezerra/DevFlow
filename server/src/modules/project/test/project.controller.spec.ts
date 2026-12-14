import { Test, TestingModule } from '@nestjs/testing';
import { ProjectController } from '../project.controller';
import { ProjectService } from '../project.service';

describe('ProjectController', () => {
  let controller: ProjectController;
  const projectServiceMock = {
    findAllSmart: jest.fn(),
    create: jest.fn(),
    findAllByUser: jest.fn(),
    findOne: jest.fn(),
    inviteUser: jest.fn(),
    acceptInvite: jest.fn(),
    joinProject: jest.fn(),
    leaveProject: jest.fn(),
    getMembers: jest.fn(),
    removeMember: jest.fn(),
    deleteProject: jest.fn(),
    getPopularTags: jest.fn(),
    update: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProjectController],
      providers: [{ provide: ProjectService, useValue: projectServiceMock }],
    }).compile();

    controller = module.get<ProjectController>(ProjectController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('acceptInvite should pass userId, projectId and notificationId (ignoring client role)', async () => {
    projectServiceMock.acceptInvite.mockResolvedValue({ success: true });
    const req = { user: { id: 'u1' } };
    const result = await controller.acceptInvite('proj-1', { notificationId: 'notif-1' }, req);

    expect(projectServiceMock.acceptInvite).toHaveBeenCalledWith('u1', 'proj-1', 'notif-1');
    expect(result).toEqual({ success: true });
  });
});
