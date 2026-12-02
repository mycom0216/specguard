const json=schema=>({'application/json':{schema}});
export function base(){
  return {
    openapi:'3.0.3', info:{title:'가상 주문 API',version:'1.0'},
    paths:{
      '/orders':{
        get:{
          parameters:[{in:'query',name:'status',schema:{type:'string',enum:['new','paid']}}],
          responses:{'200':{description:'주문',content:json({type:'object',required:['id','total'],properties:{id:{type:'integer'},total:{type:'number'},status:{type:'string',enum:['new','paid']}}})}}
        },
        post:{
          requestBody:{required:true,content:json({type:'object',required:['sku'],properties:{sku:{type:'string'},quantity:{type:'integer',nullable:true}}})},
          responses:{'201':{description:'생성',content:json({type:'object',properties:{id:{type:'integer'}}})}}
        }
      },
      '/legacy-orders':{get:{responses:{'200':{description:'구버전'}}}}
    }
  };
}
export const pair=()=>{const before=base(),after=structuredClone(before);after.info.version='2.0';const op=after.paths['/orders'];op.get.parameters[0].required=true;op.get.parameters[0].schema.enum=['paid'];delete op.get.responses['200'].content['application/json'].schema.properties.total;op.get.responses['200'].content['application/json'].schema.required=['id'];op.get.responses['200'].content['application/json'].schema.properties.id.type='string';op.get.responses['200'].content['application/json'].schema.properties.status.enum.push('refunded');op.post.requestBody.content['application/json'].schema.required.push('quantity');op.post.requestBody.content['application/json'].schema.properties.quantity.nullable=false;delete after.paths['/legacy-orders'];after.paths['/health']={get:{responses:{'200':{description:'정상'}}}};return {before,after};};
