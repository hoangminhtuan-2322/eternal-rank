export const metrics=['hunt','boss','tower','idle','gear','ore'] as const;
export type Metric=typeof metrics[number];
export type QuestGroup='main'|'side'|'daily'|'weekly';
export type Scope='life'|'day'|'week';
export type Quest={id:string;group:QuestGroup;scope:Scope;vi:string;en:string;metric:Metric;target:number;exp:number;gold:number;previous?:string};
function q(id:string,group:QuestGroup,vi:string,en:string,metric:Metric,target:number,exp:number,gold:number,previous?:string):Quest{
 return {id,group,scope:group==='daily'?'day':group==='weekly'?'week':'life',vi,en,metric,target,exp,gold,...(previous?{previous}:{})};
}
export const quests:readonly Quest[]=[
 q('m01','main','Bước chân đầu tiên','First steps','hunt',1,60,40),
 q('m02','main','Thợ săn Khởi Nguyên','Origin hunter','hunt',5,160,100,'m01'),
 q('m03','main','Tu luyện đầu tiên','First cultivation','idle',30,220,120,'m02'),
 q('m04','main','Chiến lợi phẩm','Spoils of battle','gear',3,350,200,'m03'),
 q('m05','main','Thử thách Vua Rêu','The first dungeon','boss',1,500,300,'m04'),
 q('m06','main','Chân tháp','Foot of the tower','tower',5,650,400,'m05'),
 q('m07','main','Hành trình thợ săn','Hunter journey','hunt',30,900,500,'m06'),
 q('m08','main','Chinh phục phó bản','Dungeon conqueror','boss',5,1200,750,'m07'),
 q('m09','main','Vượt mây','Beyond the clouds','tower',30,2200,1300,'m08'),
 q('m10','main','Chạm tới vĩnh hằng','Reach eternity','tower',100,6000,4000,'m09'),
 q('s01','side','Thu thập quặng','Gather ore','ore',10,120,80),
 q('s02','side','Nhà sưu tầm','Collector','gear',10,400,250),
 q('s03','side','Bền bỉ','Persistence','hunt',50,600,400),
 q('s04','side','Đêm tu luyện','Night cultivation','idle',360,700,450),
 q('s05','side','Kẻ săn Boss','Boss hunter','boss',10,1400,900),
 q('s06','side','Thử thách tầng 20','Twentieth floor','tower',20,1200,800),
 q('s07','side','Kho báu dưới đất','Buried treasure','ore',100,1400,900),
 q('s08','side','Nửa đường tới trời','Halfway to heaven','tower',50,3000,2000),
 q('d01','daily','Săn quái hàng ngày','Daily hunt','hunt',3,60,30),
 q('d02','daily','Một trận Boss','Daily boss','boss',1,100,60),
 q('d03','daily','Tu luyện thư thái','Daily cultivation','idle',30,60,40),
 q('d04','daily','Chiến lợi phẩm nhỏ','Daily spoils','gear',1,60,35),
 q('d05','daily','Thu thập hàng ngày','Daily gathering','ore',5,50,35),
 q('d06','daily','Thợ săn tinh anh','Elite hunter','hunt',10,80,50),
 q('w01','weekly','Tuần thợ săn','Weekly hunt','hunt',25,450,250),
 q('w02','weekly','Tuần phó bản','Weekly dungeons','boss',5,750,450),
 q('w03','weekly','Tu luyện dài hạn','Weekly cultivation','idle',240,500,300),
 q('w04','weekly','Nhà sưu tầm tuần','Weekly collector','gear',8,450,300),
 q('w05','weekly','Tuần nguyên liệu','Weekly gathering','ore',50,450,300),
 q('w06','weekly','Bậc thầy phó bản','Dungeon master','boss',10,650,400)
];
export const questById=(id:unknown)=>quests.find(q=>q.id===id);
